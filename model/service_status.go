package model

import (
	"errors"
	"time"

	"github.com/QuantumNous/new-api/common"

	"gorm.io/gorm"
)

// ServiceMonitor status constants
const (
	ServiceMonitorStatusUnknown  = 0 // Never checked / initializing
	ServiceMonitorStatusOK       = 1 // Healthy
	ServiceMonitorStatusDegraded = 2 // Slow / partial failure
	ServiceMonitorStatusDown     = 3 // Unhealthy
)

// ServiceLine represents a server line / regional group that hosts a set of
// service monitors. Administrators configure one ServiceLine per upstream
// route (e.g. "China Direct", "US Optimized", "Global CDN") and attach
// multiple monitors to it.
type ServiceLine struct {
	Id          int    `json:"id"`
	Name        string `json:"name" gorm:"type:varchar(128);not null;index"`
	Description string `json:"description" gorm:"type:varchar(500);default:''"`
	Icon        string `json:"icon" gorm:"type:varchar(64);default:''"`
	Color       string `json:"color" gorm:"type:varchar(32);default:''"`
	SortOrder   int    `json:"sort_order" gorm:"default:0"`
	Enabled     bool   `json:"enabled" gorm:"default:true"`
	CreatedAt   int64  `json:"created_at" gorm:"bigint"`
	UpdatedAt   int64  `json:"updated_at" gorm:"bigint"`
}

func (l *ServiceLine) BeforeCreate(tx *gorm.DB) error {
	now := common.GetTimestamp()
	l.CreatedAt = now
	l.UpdatedAt = now
	return nil
}

func (l *ServiceLine) BeforeUpdate(tx *gorm.DB) error {
	l.UpdatedAt = common.GetTimestamp()
	return nil
}

// ServiceMonitor describes a single probe target (HTTP endpoint) that is
// scheduled to be periodically checked. It captures the latest rollup stats
// (uptime / latency / status) so the public status page can be rendered
// without recomputing historical aggregates on every request.
type ServiceMonitor struct {
	Id             int    `json:"id"`
	LineId         int    `json:"line_id" gorm:"index"`
	Name           string `json:"name" gorm:"type:varchar(128);not null"`
	Description    string `json:"description" gorm:"type:varchar(500);default:''"`
	ModelTag       string `json:"model_tag" gorm:"type:varchar(128);default:''"`
	Method         string `json:"method" gorm:"type:varchar(16);not null;default:'GET'"`
	URL            string `json:"url" gorm:"type:varchar(1024);not null;default:''"`
	RequestHeaders string `json:"request_headers" gorm:"type:text"`
	RequestBody    string `json:"request_body" gorm:"type:text"`
	ExpectedStatus int    `json:"expected_status" gorm:"default:200"`
	TimeoutMs      int    `json:"timeout_ms" gorm:"default:10000"`
	IntervalSec    int    `json:"interval_sec" gorm:"default:60"`
	SortOrder      int    `json:"sort_order" gorm:"default:0"`
	Enabled        bool   `json:"enabled" gorm:"default:true"`

	// Rollup state (updated by worker)
	LastStatus       int     `json:"last_status" gorm:"default:0"`
	LastLatencyMs    int     `json:"last_latency_ms" gorm:"default:0"`
	LastCheckedAt    int64   `json:"last_checked_at" gorm:"bigint;default:0"`
	Uptime24h        float64 `json:"uptime_24h" gorm:"default:0"`
	AvgLatency24hMs  int     `json:"avg_latency_24h_ms" gorm:"default:0"`
	TotalChecks24h   int     `json:"total_checks_24h" gorm:"default:0"`
	FailedChecks24h  int     `json:"failed_checks_24h" gorm:"default:0"`
	LastErrorMessage string  `json:"last_error_message" gorm:"type:varchar(500);default:''"`

	CreatedAt int64 `json:"created_at" gorm:"bigint"`
	UpdatedAt int64 `json:"updated_at" gorm:"bigint"`
}

func (m *ServiceMonitor) BeforeCreate(tx *gorm.DB) error {
	now := common.GetTimestamp()
	m.CreatedAt = now
	m.UpdatedAt = now
	if m.Method == "" {
		m.Method = "GET"
	}
	if m.ExpectedStatus == 0 {
		m.ExpectedStatus = 200
	}
	if m.TimeoutMs == 0 {
		m.TimeoutMs = 10000
	}
	if m.IntervalSec == 0 {
		m.IntervalSec = 60
	}
	return nil
}

func (m *ServiceMonitor) BeforeUpdate(tx *gorm.DB) error {
	m.UpdatedAt = common.GetTimestamp()
	return nil
}

// ServiceMonitorRecord keeps a single historical probe outcome. The worker
// prunes old rows so the table only retains ~24h of history.
type ServiceMonitorRecord struct {
	Id         int64  `json:"id"`
	MonitorId  int    `json:"monitor_id" gorm:"index"`
	Status     int    `json:"status" gorm:"default:0"`
	LatencyMs  int    `json:"latency_ms" gorm:"default:0"`
	StatusCode int    `json:"status_code" gorm:"default:0"`
	ErrorMsg   string `json:"error_msg" gorm:"type:varchar(500);default:''"`
	CheckedAt  int64  `json:"checked_at" gorm:"bigint;index"`
}

// ---- ServiceLine CRUD ----

func GetAllServiceLines() ([]*ServiceLine, error) {
	var lines []*ServiceLine
	err := DB.Order("sort_order asc, id asc").Find(&lines).Error
	return lines, err
}

func GetEnabledServiceLines() ([]*ServiceLine, error) {
	var lines []*ServiceLine
	err := DB.Where("enabled = ?", true).Order("sort_order asc, id asc").Find(&lines).Error
	return lines, err
}

func GetServiceLineById(id int) (*ServiceLine, error) {
	var line ServiceLine
	if err := DB.First(&line, id).Error; err != nil {
		return nil, err
	}
	return &line, nil
}

func CreateServiceLine(line *ServiceLine) error {
	return DB.Create(line).Error
}

func UpdateServiceLine(line *ServiceLine) error {
	return DB.Save(line).Error
}

func DeleteServiceLine(id int) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		// Cascade delete dependent monitors + records
		var monitorIds []int
		if err := tx.Model(&ServiceMonitor{}).Where("line_id = ?", id).Pluck("id", &monitorIds).Error; err != nil {
			return err
		}
		if len(monitorIds) > 0 {
			if err := tx.Where("monitor_id IN ?", monitorIds).Delete(&ServiceMonitorRecord{}).Error; err != nil {
				return err
			}
			if err := tx.Where("line_id = ?", id).Delete(&ServiceMonitor{}).Error; err != nil {
				return err
			}
		}
		return tx.Delete(&ServiceLine{}, id).Error
	})
}

// ---- ServiceMonitor CRUD ----

func GetAllServiceMonitors() ([]*ServiceMonitor, error) {
	var monitors []*ServiceMonitor
	err := DB.Order("sort_order asc, id asc").Find(&monitors).Error
	return monitors, err
}

func GetEnabledServiceMonitors() ([]*ServiceMonitor, error) {
	var monitors []*ServiceMonitor
	err := DB.Where("enabled = ?", true).Order("sort_order asc, id asc").Find(&monitors).Error
	return monitors, err
}

func GetServiceMonitorById(id int) (*ServiceMonitor, error) {
	var monitor ServiceMonitor
	if err := DB.First(&monitor, id).Error; err != nil {
		return nil, err
	}
	return &monitor, nil
}

func CreateServiceMonitor(m *ServiceMonitor) error {
	if m.LineId <= 0 {
		return errors.New("line_id is required")
	}
	if m.URL == "" {
		return errors.New("url is required")
	}
	return DB.Create(m).Error
}

func UpdateServiceMonitor(m *ServiceMonitor) error {
	return DB.Save(m).Error
}

func DeleteServiceMonitor(id int) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("monitor_id = ?", id).Delete(&ServiceMonitorRecord{}).Error; err != nil {
			return err
		}
		return tx.Delete(&ServiceMonitor{}, id).Error
	})
}

// UpdateServiceMonitorRollup writes the rollup stats from the worker.
// Using Updates keeps us compatible across all supported databases.
func UpdateServiceMonitorRollup(id int, patch map[string]interface{}) error {
	return DB.Model(&ServiceMonitor{}).Where("id = ?", id).Updates(patch).Error
}

// ---- ServiceMonitorRecord helpers ----

func InsertServiceMonitorRecord(r *ServiceMonitorRecord) error {
	if r.CheckedAt == 0 {
		r.CheckedAt = common.GetTimestamp()
	}
	return DB.Create(r).Error
}

// GetRecentServiceMonitorRecords returns the latest `limit` records for a
// single monitor, newest-first. Used for the "Recent Status" status bars on
// the public page.
func GetRecentServiceMonitorRecords(monitorId, limit int) ([]*ServiceMonitorRecord, error) {
	if limit <= 0 {
		limit = 60
	}
	var records []*ServiceMonitorRecord
	err := DB.Where("monitor_id = ?", monitorId).Order("checked_at desc, id desc").Limit(limit).Find(&records).Error
	return records, err
}

// PruneServiceMonitorRecords removes records older than the given retention
// window. Called periodically by the worker.
func PruneServiceMonitorRecords(retention time.Duration) error {
	cutoff := time.Now().Add(-retention).Unix()
	return DB.Where("checked_at < ?", cutoff).Delete(&ServiceMonitorRecord{}).Error
}

// Aggregate24hStats computes (totalChecks, failedChecks, avgLatency, uptime%)
// for the given monitor over the last 24h from the records table.
func Aggregate24hStats(monitorId int) (total int, failed int, avgLatencyMs int, uptime float64, err error) {
	cutoff := time.Now().Add(-24 * time.Hour).Unix()
	var rows []ServiceMonitorRecord
	if err = DB.Where("monitor_id = ? AND checked_at >= ?", monitorId, cutoff).Find(&rows).Error; err != nil {
		return
	}
	total = len(rows)
	if total == 0 {
		return
	}
	var sumLatency int64
	successCount := 0
	for _, r := range rows {
		sumLatency += int64(r.LatencyMs)
		if r.Status == ServiceMonitorStatusOK {
			successCount++
		} else {
			failed++
		}
	}
	avgLatencyMs = int(sumLatency / int64(total))
	uptime = float64(successCount) / float64(total) * 100.0
	return
}
