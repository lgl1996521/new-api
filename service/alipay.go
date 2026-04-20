package service

import (
	"errors"
	"strconv"
	"sync"

	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/system_setting"

	"github.com/smartwalle/alipay/v3"
)

var (
	alipayClient     *alipay.Client
	alipayClientLock sync.RWMutex
	alipayClientKey  string
)

// GetAlipayClient lazily constructs and memoises an *alipay.Client instance
// using the current admin configuration. The cached client is invalidated
// whenever the configuration fingerprint changes, so updates to the admin
// config take effect without a process restart.
func GetAlipayClient() (*alipay.Client, error) {
	if !setting.AlipayEnabled {
		return nil, errors.New("alipay is not enabled")
	}
	if setting.AlipayAppId == "" {
		return nil, errors.New("alipay app id is empty")
	}
	if setting.AlipayAppPrivateKey == "" {
		return nil, errors.New("alipay app private key is empty")
	}
	if setting.AlipayPublicKey == "" && setting.AlipayCertPublicKey == "" {
		return nil, errors.New("alipay public key / cert is empty")
	}

	key := alipayConfigKey()

	alipayClientLock.RLock()
	if alipayClient != nil && alipayClientKey == key {
		defer alipayClientLock.RUnlock()
		return alipayClient, nil
	}
	alipayClientLock.RUnlock()

	alipayClientLock.Lock()
	defer alipayClientLock.Unlock()
	if alipayClient != nil && alipayClientKey == key {
		return alipayClient, nil
	}

	client, err := alipay.New(setting.AlipayAppId, setting.AlipayAppPrivateKey, setting.AlipayIsProduction)
	if err != nil {
		return nil, err
	}

	// Cert mode: load all three certs together.
	if setting.AlipayAppPublicCert != "" && setting.AlipayRootCert != "" && setting.AlipayCertPublicKey != "" {
		if err := client.LoadAppCertPublicKey(setting.AlipayAppPublicCert); err != nil {
			return nil, err
		}
		if err := client.LoadAliPayRootCert(setting.AlipayRootCert); err != nil {
			return nil, err
		}
		if err := client.LoadAlipayCertPublicKey(setting.AlipayCertPublicKey); err != nil {
			return nil, err
		}
	} else {
		if err := client.LoadAliPayPublicKey(setting.AlipayPublicKey); err != nil {
			return nil, err
		}
	}

	alipayClient = client
	alipayClientKey = key
	return alipayClient, nil
}

// InvalidateAlipayClient forces the next GetAlipayClient call to rebuild the
// client. Call this after mutating the settings if the caller wants to be
// conservative; otherwise the fingerprint-based cache handles it.
func InvalidateAlipayClient() {
	alipayClientLock.Lock()
	defer alipayClientLock.Unlock()
	alipayClient = nil
	alipayClientKey = ""
}

func alipayConfigKey() string {
	// Short fingerprint that changes whenever any secret input changes.
	return setting.AlipayAppId + "|" +
		strconv.FormatBool(setting.AlipayIsProduction) + "|" +
		shortFingerprint(setting.AlipayAppPrivateKey) + "|" +
		shortFingerprint(setting.AlipayPublicKey) + "|" +
		shortFingerprint(setting.AlipayAppPublicCert) + "|" +
		shortFingerprint(setting.AlipayRootCert) + "|" +
		shortFingerprint(setting.AlipayCertPublicKey)
}

func shortFingerprint(s string) string {
	if len(s) <= 16 {
		return s
	}
	return s[:8] + "..." + s[len(s)-8:]
}

// AlipayReturnUrl resolves the URL the payer is redirected to after a
// successful payment.
func AlipayReturnUrl() string {
	if setting.AlipayReturnUrl != "" {
		return setting.AlipayReturnUrl
	}
	return system_setting.ServerAddress + "/console/log"
}

// AlipayNotifyUrl resolves the async callback URL for the topup flow.
func AlipayNotifyUrl() string {
	if setting.AlipayNotifyUrl != "" {
		return setting.AlipayNotifyUrl
	}
	return GetCallbackAddress() + "/api/user/pay/alipay/notify"
}

// AlipaySubscriptionNotifyUrl is the async callback for subscription orders.
func AlipaySubscriptionNotifyUrl() string {
	return GetCallbackAddress() + "/api/subscription/alipay/notify"
}

// AlipaySubscriptionReturnUrl is the browser redirect URL after a
// subscription payment has been submitted to Alipay.
func AlipaySubscriptionReturnUrl() string {
	return system_setting.ServerAddress + "/console/subscription"
}
