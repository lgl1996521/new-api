package controller

import (
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"

	"github.com/gin-gonic/gin"
)

// Public response DTOs ------------------------------------------------------

// ServiceStatusMonitorDTO is the public-facing snapshot of a monitor that the
// status page renders. We intentionally hide sensitive fields such as
// request_body / headers.
type ServiceStatusMonitorDTO struct {
	Id              int     `json:"id"`
	Name            string  `json:"name"`
	Description     string  `json:"description"`
	ModelTag        string  `json:"model_tag"`
	LastStatus      int     `json:"last_status"`
	LastLatencyMs   int     `json:"last_latency_ms"`
	LastCheckedAt   int64   `json:"last_checked_at"`
	Uptime24h       float64 `json:"uptime_24h"`
	AvgLatency24hMs int     `json:"avg_latency_24h_ms"`
	TotalChecks24h  int     `json:"total_checks_24h"`
	FailedChecks24h int     `json:"failed_checks_24h"`
	Recent          []int   `json:"recent"` // Oldest-first status codes (for heat bar)
}

type ServiceStatusLineDTO struct {
	Id          int                       `json:"id"`
	Name        string                    `json:"name"`
	Description string                    `json:"description"`
	Icon        string                    `json:"icon"`
	Color       string                    `json:"color"`
	Monitors    []ServiceStatusMonitorDTO `json:"monitors"`
}

// GetPublicServiceStatus returns the full status board for anonymous users.
// GET /api/service-status
func GetPublicServiceStatus(c *gin.Context) {
	lines, err := model.GetEnabledServiceLines()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	monitors, err := model.GetEnabledServiceMonitors()
	if err != nil {
		common.ApiError(c, err)
		return
	}

	monitorsByLine := make(map[int][]*model.ServiceMonitor, len(lines))
	for _, m := range monitors {
		monitorsByLine[m.LineId] = append(monitorsByLine[m.LineId], m)
	}

	result := make([]ServiceStatusLineDTO, 0, len(lines))
	for _, l := range lines {
		dto := ServiceStatusLineDTO{
			Id:          l.Id,
			Name:        l.Name,
			Description: l.Description,
			Icon:        l.Icon,
			Color:       l.Color,
			Monitors:    []ServiceStatusMonitorDTO{},
		}
		for _, m := range monitorsByLine[l.Id] {
			recent := buildRecentStatusSlice(m.Id, 60)
			dto.Monitors = append(dto.Monitors, ServiceStatusMonitorDTO{
				Id:              m.Id,
				Name:            m.Name,
				Description:     m.Description,
				ModelTag:        m.ModelTag,
				LastStatus:      m.LastStatus,
				LastLatencyMs:   m.LastLatencyMs,
				LastCheckedAt:   m.LastCheckedAt,
				Uptime24h:       m.Uptime24h,
				AvgLatency24hMs: m.AvgLatency24hMs,
				TotalChecks24h:  m.TotalChecks24h,
				FailedChecks24h: m.FailedChecks24h,
				Recent:          recent,
			})
		}
		result = append(result, dto)
	}
	common.ApiSuccess(c, result)
}

func buildRecentStatusSlice(monitorId, limit int) []int {
	records, err := model.GetRecentServiceMonitorRecords(monitorId, limit)
	if err != nil || len(records) == 0 {
		return []int{}
	}
	out := make([]int, 0, len(records))
	// Records come newest-first from DB; flip to oldest-first for rendering.
	for i := len(records) - 1; i >= 0; i-- {
		out = append(out, records[i].Status)
	}
	return out
}

// Admin endpoints -----------------------------------------------------------

type serviceLinePayload struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	Color       string `json:"color"`
	SortOrder   int    `json:"sort_order"`
	Enabled     *bool  `json:"enabled"`
}

// AdminListServiceLines returns all lines (including disabled) for admins.
func AdminListServiceLines(c *gin.Context) {
	lines, err := model.GetAllServiceLines()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, lines)
}

func AdminCreateServiceLine(c *gin.Context) {
	var p serviceLinePayload
	if err := c.ShouldBindJSON(&p); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	if p.Name == "" {
		common.ApiErrorMsg(c, "name is required")
		return
	}
	line := &model.ServiceLine{
		Name:        p.Name,
		Description: p.Description,
		Icon:        p.Icon,
		Color:       p.Color,
		SortOrder:   p.SortOrder,
		Enabled:     true,
	}
	if p.Enabled != nil {
		line.Enabled = *p.Enabled
	}
	if err := model.CreateServiceLine(line); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, line)
}

func AdminUpdateServiceLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "invalid id")
		return
	}
	var p serviceLinePayload
	if err := c.ShouldBindJSON(&p); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	line, err := model.GetServiceLineById(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	line.Name = p.Name
	line.Description = p.Description
	line.Icon = p.Icon
	line.Color = p.Color
	line.SortOrder = p.SortOrder
	if p.Enabled != nil {
		line.Enabled = *p.Enabled
	}
	if err := model.UpdateServiceLine(line); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, line)
}

func AdminDeleteServiceLine(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "invalid id")
		return
	}
	if err := model.DeleteServiceLine(id); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"id": id})
}

type serviceMonitorPayload struct {
	LineId         int    `json:"line_id"`
	Name           string `json:"name"`
	Description    string `json:"description"`
	ModelTag       string `json:"model_tag"`
	Method         string `json:"method"`
	URL            string `json:"url"`
	RequestHeaders string `json:"request_headers"`
	RequestBody    string `json:"request_body"`
	ExpectedStatus int    `json:"expected_status"`
	TimeoutMs      int    `json:"timeout_ms"`
	IntervalSec    int    `json:"interval_sec"`
	SortOrder      int    `json:"sort_order"`
	Enabled        *bool  `json:"enabled"`
}

func AdminListServiceMonitors(c *gin.Context) {
	monitors, err := model.GetAllServiceMonitors()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, monitors)
}

func AdminCreateServiceMonitor(c *gin.Context) {
	var p serviceMonitorPayload
	if err := c.ShouldBindJSON(&p); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	if p.LineId <= 0 || p.Name == "" || p.URL == "" {
		common.ApiErrorMsg(c, "line_id, name, url are required")
		return
	}
	m := &model.ServiceMonitor{
		LineId:         p.LineId,
		Name:           p.Name,
		Description:    p.Description,
		ModelTag:       p.ModelTag,
		Method:         p.Method,
		URL:            p.URL,
		RequestHeaders: p.RequestHeaders,
		RequestBody:    p.RequestBody,
		ExpectedStatus: p.ExpectedStatus,
		TimeoutMs:      p.TimeoutMs,
		IntervalSec:    p.IntervalSec,
		SortOrder:      p.SortOrder,
		Enabled:        true,
	}
	if p.Enabled != nil {
		m.Enabled = *p.Enabled
	}
	if err := model.CreateServiceMonitor(m); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, m)
}

func AdminUpdateServiceMonitor(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "invalid id")
		return
	}
	var p serviceMonitorPayload
	if err := c.ShouldBindJSON(&p); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	m, err := model.GetServiceMonitorById(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if p.LineId > 0 {
		m.LineId = p.LineId
	}
	m.Name = p.Name
	m.Description = p.Description
	m.ModelTag = p.ModelTag
	m.Method = p.Method
	m.URL = p.URL
	m.RequestHeaders = p.RequestHeaders
	m.RequestBody = p.RequestBody
	m.ExpectedStatus = p.ExpectedStatus
	m.TimeoutMs = p.TimeoutMs
	m.IntervalSec = p.IntervalSec
	m.SortOrder = p.SortOrder
	if p.Enabled != nil {
		m.Enabled = *p.Enabled
	}
	if err := model.UpdateServiceMonitor(m); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, m)
}

func AdminDeleteServiceMonitor(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "invalid id")
		return
	}
	if err := model.DeleteServiceMonitor(id); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"id": id})
}

// AdminTriggerServiceMonitorCheck runs a single probe synchronously so the
// admin UI can show immediate feedback after saving a monitor.
func AdminTriggerServiceMonitorCheck(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "invalid id")
		return
	}
	record, err := service.RunMonitorProbeNow(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, record)
}
