package service

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

// Tunables (exposed as vars so tests can tweak them)
var (
	// ServiceStatusWorkerTick controls how frequently the scheduler scans for
	// due monitors. The per-monitor interval is still respected via
	// LastCheckedAt; this only bounds wake-up granularity.
	ServiceStatusWorkerTick = 5 * time.Second

	// ServiceStatusRecordRetention bounds how much probe history is kept in
	// the database. Older records are pruned once per rollup pass.
	ServiceStatusRecordRetention = 25 * time.Hour

	// ServiceStatusMaxConcurrency caps the number of probes that may run
	// concurrently to avoid thundering-herd of outbound requests.
	ServiceStatusMaxConcurrency = 16

	// ServiceStatusDegradedThresholdMs treats "slow but successful" probes as
	// degraded when the wall-clock latency is above this value.
	ServiceStatusDegradedThresholdMs = 3000
)

var (
	serviceStatusOnce sync.Once
	serviceStatusStop chan struct{}
	serviceStatusHTTP = &http.Client{
		Transport: &http.Transport{
			MaxIdleConns:        32,
			MaxIdleConnsPerHost: 8,
			IdleConnTimeout:     90 * time.Second,
		},
	}
)

// StartServiceStatusWorker boots the periodic service-status probe worker.
// Safe to call multiple times; only the first call has effect.
func StartServiceStatusWorker() {
	serviceStatusOnce.Do(func() {
		serviceStatusStop = make(chan struct{})
		go serviceStatusWorkerLoop()
		common.SysLog("service status worker started")
	})
}

// StopServiceStatusWorker is primarily used in tests / graceful shutdown.
func StopServiceStatusWorker() {
	if serviceStatusStop != nil {
		close(serviceStatusStop)
		serviceStatusStop = nil
	}
}

func serviceStatusWorkerLoop() {
	pruneTicker := time.NewTicker(30 * time.Minute)
	defer pruneTicker.Stop()

	// Run once immediately on startup so the UI has fresh data sooner.
	runServiceStatusPass()

	ticker := time.NewTicker(ServiceStatusWorkerTick)
	defer ticker.Stop()

	for {
		select {
		case <-serviceStatusStop:
			return
		case <-ticker.C:
			runServiceStatusPass()
		case <-pruneTicker.C:
			if err := model.PruneServiceMonitorRecords(ServiceStatusRecordRetention); err != nil {
				common.SysError("prune service monitor records failed: " + err.Error())
			}
		}
	}
}

func runServiceStatusPass() {
	defer func() {
		if r := recover(); r != nil {
			common.SysError("service status worker panic recovered")
		}
	}()

	monitors, err := model.GetEnabledServiceMonitors()
	if err != nil {
		common.SysError("service status worker: load monitors failed: " + err.Error())
		return
	}
	now := common.GetTimestamp()
	due := make([]*model.ServiceMonitor, 0, len(monitors))
	for _, m := range monitors {
		interval := int64(m.IntervalSec)
		if interval <= 0 {
			interval = 60
		}
		if now-m.LastCheckedAt >= interval {
			due = append(due, m)
		}
	}
	if len(due) == 0 {
		return
	}

	sem := make(chan struct{}, ServiceStatusMaxConcurrency)
	var wg sync.WaitGroup
	for _, m := range due {
		wg.Add(1)
		sem <- struct{}{}
		go func(mon *model.ServiceMonitor) {
			defer wg.Done()
			defer func() { <-sem }()
			defer func() {
				if r := recover(); r != nil {
					common.SysError("probe panic recovered")
				}
			}()
			runMonitorProbe(mon)
		}(m)
	}
	wg.Wait()
}

// RunMonitorProbeNow executes a single probe synchronously, bypassing the
// interval gate. Used by the admin "test now" endpoint and by the worker.
func RunMonitorProbeNow(id int) (*model.ServiceMonitorRecord, error) {
	m, err := model.GetServiceMonitorById(id)
	if err != nil {
		return nil, err
	}
	return runMonitorProbe(m), nil
}

func runMonitorProbe(m *model.ServiceMonitor) *model.ServiceMonitorRecord {
	timeout := time.Duration(m.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	method := strings.ToUpper(strings.TrimSpace(m.Method))
	if method == "" {
		method = http.MethodGet
	}

	var body io.Reader
	if m.RequestBody != "" && method != http.MethodGet && method != http.MethodHead {
		body = bytes.NewBufferString(m.RequestBody)
	}

	req, err := http.NewRequestWithContext(ctx, method, m.URL, body)
	record := &model.ServiceMonitorRecord{
		MonitorId: m.Id,
		CheckedAt: common.GetTimestamp(),
	}
	if err != nil {
		record.Status = model.ServiceMonitorStatusDown
		record.ErrorMsg = truncateErr(err.Error())
		persistProbe(m, record)
		return record
	}

	applyRequestHeaders(req, m.RequestHeaders, m.RequestBody)

	start := time.Now()
	resp, err := serviceStatusHTTP.Do(req)
	latency := time.Since(start).Milliseconds()
	record.LatencyMs = int(latency)
	if err != nil {
		record.Status = model.ServiceMonitorStatusDown
		record.ErrorMsg = truncateErr(err.Error())
		persistProbe(m, record)
		return record
	}
	defer resp.Body.Close()
	// Drain body so the connection can be reused.
	_, _ = io.Copy(io.Discard, resp.Body)

	record.StatusCode = resp.StatusCode
	expected := m.ExpectedStatus
	if expected == 0 {
		expected = 200
	}
	matched := resp.StatusCode == expected || (expected == 200 && resp.StatusCode >= 200 && resp.StatusCode < 300)
	if !matched {
		record.Status = model.ServiceMonitorStatusDown
		record.ErrorMsg = "unexpected status code"
	} else if int(latency) > ServiceStatusDegradedThresholdMs {
		record.Status = model.ServiceMonitorStatusDegraded
	} else {
		record.Status = model.ServiceMonitorStatusOK
	}
	persistProbe(m, record)
	return record
}

func persistProbe(m *model.ServiceMonitor, r *model.ServiceMonitorRecord) {
	if err := model.InsertServiceMonitorRecord(r); err != nil {
		common.SysError("insert service monitor record failed: " + err.Error())
	}
	// Recompute rollups from the 24h window after every probe so the public
	// page always reflects the latest state.
	total, failed, avgLatency, uptime, err := model.Aggregate24hStats(m.Id)
	if err != nil {
		common.SysError("aggregate 24h stats failed: " + err.Error())
		return
	}
	patch := map[string]interface{}{
		"last_status":        r.Status,
		"last_latency_ms":    r.LatencyMs,
		"last_checked_at":    r.CheckedAt,
		"uptime_24h":         uptime,
		"avg_latency_24h_ms": avgLatency,
		"total_checks_24h":   total,
		"failed_checks_24h":  failed,
		"last_error_message": r.ErrorMsg,
	}
	if err := model.UpdateServiceMonitorRollup(m.Id, patch); err != nil {
		common.SysError("update service monitor rollup failed: " + err.Error())
	}
}

func applyRequestHeaders(req *http.Request, rawHeaders, body string) {
	req.Header.Set("User-Agent", "new-api-service-status-monitor/1.0")
	if body != "" && req.Method != http.MethodGet && req.Method != http.MethodHead {
		req.Header.Set("Content-Type", "application/json")
	}
	if rawHeaders == "" {
		return
	}
	var parsed map[string]string
	if err := common.UnmarshalJsonStr(rawHeaders, &parsed); err == nil {
		for k, v := range parsed {
			req.Header.Set(k, v)
		}
		return
	}
	// Fallback: parse line-based "Key: Value" format
	for _, line := range strings.Split(rawHeaders, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		idx := strings.Index(line, ":")
		if idx <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:idx])
		val := strings.TrimSpace(line[idx+1:])
		if key != "" {
			req.Header.Set(key, val)
		}
	}
}

func truncateErr(s string) string {
	const maxLen = 480
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}
