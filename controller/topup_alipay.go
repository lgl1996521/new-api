package controller

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	"github.com/smartwalle/alipay/v3"
)

// PaymentMethodAlipay identifies orders routed through the official Alipay
// Open Platform integration (as opposed to ePay's alipay channel).
const PaymentMethodAlipay = "alipay_official"

func isAlipayTopUpEnabled() bool {
	return setting.AlipayEnabled && setting.AlipayAppId != "" && setting.AlipayAppPrivateKey != ""
}

type AlipayRequest struct {
	Amount int64  `json:"amount"`
	// Device controls whether we return a pc (page) or wap URL. Defaults to
	// "pc" when omitted. Callers can pass "wap" on mobile clients.
	Device string `json:"device"`
}

// RequestAlipay creates a new topup order, drives an Alipay OpenAPI
// page/wap payment request, and returns the gateway redirect URL for the
// frontend to navigate to.
func RequestAlipay(c *gin.Context) {
	if !isAlipayTopUpEnabled() {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "支付宝官方支付未启用"})
		return
	}

	var req AlipayRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "参数错误"})
		return
	}
	if req.Amount < int64(setting.AlipayMinTopUp) {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": fmt.Sprintf("充值数量不能小于 %d", setting.AlipayMinTopUp)})
		return
	}
	if req.Amount < getMinTopup() {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": fmt.Sprintf("充值数量不能小于 %d", getMinTopup())})
		return
	}

	id := c.GetInt("id")
	group, err := model.GetUserGroup(id, true)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "获取用户分组失败"})
		return
	}
	payMoney := getPayMoney(req.Amount, group)
	if payMoney < 0.01 {
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "充值金额过低"})
		return
	}

	client, err := service.GetAlipayClient()
	if err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝客户端初始化失败 error=%q", err.Error()))
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "支付宝官方支付未正确配置"})
		return
	}

	tradeNo := fmt.Sprintf("ALI%dNO%s%d", id, common.GetRandomString(6), time.Now().Unix())
	subject := fmt.Sprintf("新 API 额度充值 (%d)", req.Amount)

	amount := req.Amount
	if operation_setting.GetQuotaDisplayType() == operation_setting.QuotaDisplayTypeTokens {
		dAmount := decimal.NewFromInt(int64(amount))
		dQuotaPerUnit := decimal.NewFromFloat(common.QuotaPerUnit)
		amount = dAmount.Div(dQuotaPerUnit).IntPart()
	}

	topUp := &model.TopUp{
		UserId:        id,
		Amount:        amount,
		Money:         payMoney,
		TradeNo:       tradeNo,
		PaymentMethod: PaymentMethodAlipay,
		CreateTime:    time.Now().Unix(),
		Status:        common.TopUpStatusPending,
	}
	if err := topUp.Insert(); err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝创建充值订单失败 user_id=%d trade_no=%s error=%q", id, tradeNo, err.Error()))
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "创建订单失败"})
		return
	}

	payURL, err := buildAlipayPayUrl(client, req.Device, tradeNo, subject, payMoney, service.AlipayNotifyUrl(), service.AlipayReturnUrl())
	if err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝 拉起支付失败 user_id=%d trade_no=%s error=%q", id, tradeNo, err.Error()))
		c.JSON(http.StatusOK, gin.H{"message": "error", "data": "拉起支付失败"})
		return
	}

	logger.LogInfo(c.Request.Context(), fmt.Sprintf("支付宝 充值订单创建成功 user_id=%d trade_no=%s amount=%d money=%.2f device=%s", id, tradeNo, req.Amount, payMoney, req.Device))
	c.JSON(http.StatusOK, gin.H{"message": "success", "url": payURL, "trade_no": tradeNo})
}

// buildAlipayPayUrl centralises the page-pay vs wap-pay dispatch so both
// topup and subscription flows share one implementation.
func buildAlipayPayUrl(client *alipay.Client, device, tradeNo, subject string, amount float64, notifyUrl, returnUrl string) (string, error) {
	total := strconv.FormatFloat(amount, 'f', 2, 64)
	switch strings.ToLower(device) {
	case "wap", "mobile", "h5":
		p := alipay.TradeWapPay{}
		p.NotifyURL = notifyUrl
		p.ReturnURL = returnUrl
		p.Subject = subject
		p.OutTradeNo = tradeNo
		p.TotalAmount = total
		p.ProductCode = "QUICK_WAP_WAY"
		u, err := client.TradeWapPay(p)
		if err != nil {
			return "", err
		}
		return u.String(), nil
	default:
		p := alipay.TradePagePay{}
		p.NotifyURL = notifyUrl
		p.ReturnURL = returnUrl
		p.Subject = subject
		p.OutTradeNo = tradeNo
		p.TotalAmount = total
		p.ProductCode = "FAST_INSTANT_TRADE_PAY"
		u, err := client.TradePagePay(p)
		if err != nil {
			return "", err
		}
		return u.String(), nil
	}
}

// AlipayNotify handles the async notification posted by Alipay once a
// payment finishes. It verifies the signature, looks up the pending order,
// and credits the user's quota exactly once.
func AlipayNotify(c *gin.Context) {
	client, err := service.GetAlipayClient()
	if err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝 webhook 失败: client 未初始化 error=%q", err.Error()))
		_, _ = c.Writer.Write([]byte("fail"))
		return
	}
	if err := c.Request.ParseForm(); err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝 webhook 解析表单失败 error=%q", err.Error()))
		_, _ = c.Writer.Write([]byte("fail"))
		return
	}
	notify, err := client.GetTradeNotification(c.Request)
	if err != nil {
		logger.LogWarn(c.Request.Context(), fmt.Sprintf("支付宝 webhook 验签失败 error=%q", err.Error()))
		_, _ = c.Writer.Write([]byte("fail"))
		return
	}
	tradeStatus := string(notify.TradeStatus)
	logger.LogInfo(c.Request.Context(), fmt.Sprintf("支付宝 webhook 收到请求 trade_no=%s trade_status=%s out_trade_no=%s", notify.TradeNo, tradeStatus, notify.OutTradeNo))

	if tradeStatus != "TRADE_SUCCESS" && tradeStatus != "TRADE_FINISHED" {
		_, _ = c.Writer.Write([]byte("success"))
		return
	}

	LockOrder(notify.OutTradeNo)
	defer UnlockOrder(notify.OutTradeNo)

	topUp := model.GetTopUpByTradeNo(notify.OutTradeNo)
	if topUp == nil {
		logger.LogWarn(c.Request.Context(), fmt.Sprintf("支付宝 webhook 订单不存在 out_trade_no=%s", notify.OutTradeNo))
		_, _ = c.Writer.Write([]byte("success"))
		return
	}
	if topUp.PaymentMethod != PaymentMethodAlipay {
		logger.LogWarn(c.Request.Context(), fmt.Sprintf("支付宝 webhook 支付方式不匹配 out_trade_no=%s payment_method=%s", notify.OutTradeNo, topUp.PaymentMethod))
		_, _ = c.Writer.Write([]byte("success"))
		return
	}
	if topUp.Status != common.TopUpStatusPending {
		_, _ = c.Writer.Write([]byte("success"))
		return
	}

	topUp.Status = common.TopUpStatusSuccess
	if err := topUp.Update(); err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝 webhook 更新订单失败 trade_no=%s error=%q", topUp.TradeNo, err.Error()))
		_, _ = c.Writer.Write([]byte("fail"))
		return
	}
	dAmount := decimal.NewFromInt(int64(topUp.Amount))
	dQuotaPerUnit := decimal.NewFromFloat(common.QuotaPerUnit)
	quotaToAdd := int(dAmount.Mul(dQuotaPerUnit).IntPart())
	if err := model.IncreaseUserQuota(topUp.UserId, quotaToAdd, true); err != nil {
		logger.LogError(c.Request.Context(), fmt.Sprintf("支付宝 webhook 增加额度失败 trade_no=%s error=%q", topUp.TradeNo, err.Error()))
		_, _ = c.Writer.Write([]byte("fail"))
		return
	}
	logger.LogInfo(c.Request.Context(), fmt.Sprintf("支付宝 webhook 充值成功 trade_no=%s user_id=%d quota_to_add=%d money=%.2f", topUp.TradeNo, topUp.UserId, quotaToAdd, topUp.Money))
	model.RecordTopupLog(topUp.UserId, fmt.Sprintf("使用支付宝官方充值成功，充值金额: %v，支付金额：%.2f", logger.LogQuota(quotaToAdd), topUp.Money), c.ClientIP(), topUp.PaymentMethod, "alipay_official")

	_, _ = c.Writer.Write([]byte("success"))
}

// AlipayReturn is where the browser lands after the user approves the
// payment on Alipay's hosted page. We simply redirect them back into the
// console — the actual quota credit is handled asynchronously via notify.
func AlipayReturn(c *gin.Context) {
	redirect := service.AlipayReturnUrl()
	c.Redirect(http.StatusFound, redirect)
}
