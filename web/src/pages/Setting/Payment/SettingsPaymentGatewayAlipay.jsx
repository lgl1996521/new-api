/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import React, { useEffect, useRef, useState } from 'react';
import { Banner, Button, Form, Row, Col, Spin } from '@douyinfe/semi-ui';
import { API, removeTrailingSlash, showError, showSuccess } from '../../../helpers';
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';

export default function SettingsPaymentGatewayAlipay(props) {
  const { t } = useTranslation();
  const sectionTitle = props.hideSectionTitle ? undefined : t('支付宝官方设置');
  const [loading, setLoading] = useState(false);
  const [inputs, setInputs] = useState({
    AlipayEnabled: false,
    AlipayAppId: '',
    AlipayAppPrivateKey: '',
    AlipayPublicKey: '',
    AlipayAppPublicCert: '',
    AlipayRootCert: '',
    AlipayCertPublicKey: '',
    AlipayIsProduction: false,
    AlipaySignType: 'RSA2',
    AlipayMinTopUp: 1,
    AlipayReturnUrl: '',
    AlipayNotifyUrl: '',
  });
  const [originInputs, setOriginInputs] = useState({});
  const formApiRef = useRef(null);

  useEffect(() => {
    if (props.options && formApiRef.current) {
      const currentInputs = {
        AlipayEnabled: props.options.AlipayEnabled === true || props.options.AlipayEnabled === 'true',
        AlipayAppId: props.options.AlipayAppId || '',
        AlipayAppPrivateKey: props.options.AlipayAppPrivateKey || '',
        AlipayPublicKey: props.options.AlipayPublicKey || '',
        AlipayAppPublicCert: props.options.AlipayAppPublicCert || '',
        AlipayRootCert: props.options.AlipayRootCert || '',
        AlipayCertPublicKey: props.options.AlipayCertPublicKey || '',
        AlipayIsProduction:
          props.options.AlipayIsProduction === true || props.options.AlipayIsProduction === 'true',
        AlipaySignType: props.options.AlipaySignType || 'RSA2',
        AlipayMinTopUp:
          props.options.AlipayMinTopUp !== undefined
            ? parseInt(props.options.AlipayMinTopUp) || 1
            : 1,
        AlipayReturnUrl: props.options.AlipayReturnUrl || '',
        AlipayNotifyUrl: props.options.AlipayNotifyUrl || '',
      };
      setInputs(currentInputs);
      setOriginInputs({ ...currentInputs });
      formApiRef.current.setValues(currentInputs);
    }
  }, [props.options]);

  const handleFormChange = (values) => setInputs(values);

  const submit = async () => {
    setLoading(true);
    try {
      const options = [];
      const keys = [
        'AlipayAppId',
        'AlipayAppPrivateKey',
        'AlipayPublicKey',
        'AlipayAppPublicCert',
        'AlipayRootCert',
        'AlipayCertPublicKey',
        'AlipaySignType',
        'AlipayReturnUrl',
        'AlipayNotifyUrl',
      ];
      keys.forEach((k) => {
        if (inputs[k] !== undefined && inputs[k] !== originInputs[k]) {
          options.push({ key: k, value: inputs[k] });
        }
      });
      if (inputs.AlipayMinTopUp !== undefined) {
        options.push({
          key: 'AlipayMinTopUp',
          value: String(parseInt(inputs.AlipayMinTopUp) || 1),
        });
      }
      options.push({
        key: 'AlipayEnabled',
        value: inputs.AlipayEnabled ? 'true' : 'false',
      });
      options.push({
        key: 'AlipayIsProduction',
        value: inputs.AlipayIsProduction ? 'true' : 'false',
      });

      const results = await Promise.all(
        options.map((opt) => API.put('/api/option/', opt)),
      );
      const errorResults = results.filter((r) => !r.data?.success);
      if (errorResults.length > 0) {
        errorResults.forEach((r) => showError(r.data?.message || t('更新失败')));
      } else {
        showSuccess(t('更新成功'));
        setOriginInputs({ ...inputs });
        props.refresh?.();
      }
    } catch (e) {
      showError(t('更新失败'));
    } finally {
      setLoading(false);
    }
  };

  const serverBase = props.options?.ServerAddress
    ? removeTrailingSlash(props.options.ServerAddress)
    : t('网站地址');

  return (
    <Spin spinning={loading}>
      <Form
        initValues={inputs}
        onValueChange={handleFormChange}
        getFormApi={(api) => (formApiRef.current = api)}
      >
        <Form.Section text={sectionTitle}>
          <Banner
            type='info'
            icon={<BookOpen size={16} />}
            description={
              <>
                {t('支付宝开放平台自助接入，使用')}
                <code style={{ margin: '0 4px' }}>smartwalle/alipay/v3</code>
                SDK。{t('异步回调地址')}：{serverBase}/api/user/pay/alipay/notify，
                {t('同步跳转地址')}：{serverBase}/api/user/pay/alipay/return
              </>
            }
            style={{ marginBottom: 12 }}
          />
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }}>
            <Col xs={24} md={12}>
              <Form.Switch
                field='AlipayEnabled'
                label={t('启用支付宝官方支付')}
                extraText={t('关闭后首页和充值页不会出现支付宝官方入口')}
              />
            </Col>
            <Col xs={24} md={12}>
              <Form.Switch
                field='AlipayIsProduction'
                label={t('生产环境')}
                extraText={t('关闭时使用沙箱网关，联调完成后再切换至生产')}
              />
            </Col>
          </Row>
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }} style={{ marginTop: 16 }}>
            <Col xs={24} md={12}>
              <Form.Input
                field='AlipayAppId'
                label={t('应用 AppId')}
                placeholder='2021xxxxxxxxxxxx'
              />
            </Col>
            <Col xs={24} md={12}>
              <Form.InputNumber
                field='AlipayMinTopUp'
                label={t('最低充值金额 (元)')}
                placeholder='1'
                min={1}
              />
            </Col>
          </Row>
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }} style={{ marginTop: 16 }}>
            <Col span={24}>
              <Form.TextArea
                field='AlipayAppPrivateKey'
                label={t('应用私钥 (PKCS1/PKCS8)')}
                placeholder={t('请粘贴 PEM 格式内容；保留为空表示不修改')}
                autosize={{ minRows: 3, maxRows: 8 }}
              />
            </Col>
          </Row>
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }} style={{ marginTop: 16 }}>
            <Col span={24}>
              <Form.TextArea
                field='AlipayPublicKey'
                label={t('支付宝公钥 (非证书模式)')}
                placeholder={t('非证书模式下填写；证书模式下可留空')}
                autosize={{ minRows: 3, maxRows: 8 }}
              />
            </Col>
          </Row>
          <Form.Section text={t('证书模式 (可选，优先级高于非证书模式)')} />
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }}>
            <Col xs={24} md={8}>
              <Form.TextArea
                field='AlipayAppPublicCert'
                label={t('应用公钥证书')}
                placeholder='-----BEGIN CERTIFICATE-----'
                autosize={{ minRows: 3, maxRows: 6 }}
              />
            </Col>
            <Col xs={24} md={8}>
              <Form.TextArea
                field='AlipayRootCert'
                label={t('支付宝根证书')}
                placeholder='-----BEGIN CERTIFICATE-----'
                autosize={{ minRows: 3, maxRows: 6 }}
              />
            </Col>
            <Col xs={24} md={8}>
              <Form.TextArea
                field='AlipayCertPublicKey'
                label={t('支付宝公钥证书')}
                placeholder='-----BEGIN CERTIFICATE-----'
                autosize={{ minRows: 3, maxRows: 6 }}
              />
            </Col>
          </Row>
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }} style={{ marginTop: 16 }}>
            <Col xs={24} md={12}>
              <Form.Input
                field='AlipayReturnUrl'
                label={t('同步跳转地址 (可选)')}
                placeholder={t('默认使用站点首页')}
              />
            </Col>
            <Col xs={24} md={12}>
              <Form.Input
                field='AlipayNotifyUrl'
                label={t('异步通知地址 (可选)')}
                placeholder={t('默认使用 /api/user/pay/alipay/notify')}
              />
            </Col>
          </Row>
        </Form.Section>
        <div style={{ marginTop: 16 }}>
          <Button theme='solid' type='primary' onClick={submit} loading={loading}>
            {t('保存')}
          </Button>
        </div>
      </Form>
    </Spin>
  );
}
