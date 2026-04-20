package setting

// Alipay official open-platform integration settings. These are persisted via
// the existing option system (see controller/option.go) and loaded into
// process-wide variables on startup, matching the pattern used by Stripe and
// other payment providers.
var (
	// AlipayEnabled gates the alipay topup path in GetTopUpInfo.
	AlipayEnabled = false

	// AlipayAppId is the APPID issued by Alipay Open Platform after you
	// register and publish an application.
	AlipayAppId = ""

	// AlipayAppPrivateKey is the RSA2 application private key (PKCS#1 or
	// PKCS#8 PEM body, without the BEGIN/END header lines).
	AlipayAppPrivateKey = ""

	// AlipayPublicKey is the Alipay-issued platform public key (non-cert
	// mode). Leave empty if using the cert-mode keys below.
	AlipayPublicKey = ""

	// AlipayAppPublicCert / AlipayRootCert / AlipayCertPublicKey are used in
	// cert-mode where the merchant uploaded certificates to Alipay Open
	// Platform. All three must be configured together.
	AlipayAppPublicCert  = ""
	AlipayRootCert       = ""
	AlipayCertPublicKey  = ""

	// AlipayIsProduction toggles the Alipay gateway between the sandbox
	// (openapi.alipaydev.com) and production (openapi.alipay.com).
	AlipayIsProduction = true

	// AlipaySignType is the signature algorithm — "RSA2" is the Alipay
	// default and the only value we officially support.
	AlipaySignType = "RSA2"

	// AlipayMinTopUp is the lowest acceptable topup amount (in the admin's
	// quota display unit) when paying via alipay.
	AlipayMinTopUp = 1

	// AlipayReturnUrl overrides the default return URL on successful
	// payment. If empty, we fall back to ServerAddress + "/console/log".
	AlipayReturnUrl = ""

	// AlipayNotifyUrl overrides the default notify URL. Useful when the
	// gateway runs behind a separate public domain.
	AlipayNotifyUrl = ""
)
