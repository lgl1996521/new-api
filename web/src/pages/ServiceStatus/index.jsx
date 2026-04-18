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

import React, { useEffect, useState } from 'react';
import { Card, Typography, Spin, Empty, Tag, Tooltip, Button } from '@douyinfe/semi-ui';
import { API, showError } from '../../helpers';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';

const { Title, Text } = Typography;

const STATUS_COLOR = {
  0: 'var(--semi-color-tertiary-light-hover)', // unknown / no data
  1: 'var(--semi-color-success)',
  2: 'var(--semi-color-warning)',
  3: 'var(--semi-color-danger)',
};

const STATUS_LABEL = {
  0: '未知',
  1: '正常',
  2: '性能下降',
  3: '不可用',
};

const lineOverallStatus = (monitors) => {
  if (!monitors || monitors.length === 0) return 0;
  let worst = 0;
  for (const m of monitors) {
    if (m.last_status > worst) worst = m.last_status;
  }
  return worst;
};

const HeatBar = ({ recent }) => {
  const cells = [];
  // normalize to 60 cells, left = older, right = newer
  const arr = recent && recent.length > 0 ? recent.slice(-60) : [];
  const pad = 60 - arr.length;
  for (let i = 0; i < pad; i++) cells.push(0);
  for (const s of arr) cells.push(s);
  return (
    <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 20 }}>
      {cells.map((s, i) => (
        <div
          key={i}
          title={STATUS_LABEL[s] || '未知'}
          style={{
            width: 6,
            height: 20,
            borderRadius: 2,
            backgroundColor: STATUS_COLOR[s] || STATUS_COLOR[0],
            opacity: s === 0 ? 0.35 : 1,
          }}
        />
      ))}
    </div>
  );
};

const MonitorRow = ({ m, t }) => {
  const uptime =
    m.total_checks_24h > 0
      ? ((1 - m.failed_checks_24h / m.total_checks_24h) * 100).toFixed(2)
      : '—';
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '10px 0',
        borderBottom: '1px solid var(--semi-color-border)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Text strong>{m.name}</Text>
            {m.model_tag ? <Tag size='small'>{m.model_tag}</Tag> : null}
          </div>
          {m.description ? (
            <Text type='tertiary' size='small'>
              {m.description}
            </Text>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Tooltip content={STATUS_LABEL[m.last_status] || '未知'}>
            <span
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: '50%',
                backgroundColor: STATUS_COLOR[m.last_status] || STATUS_COLOR[0],
              }}
            />
          </Tooltip>
          <Text size='small'>
            {t('延迟')}: {m.last_latency_ms || 0} ms
          </Text>
          <Text size='small'>
            {t('24h 可用率')}: {uptime}%
          </Text>
        </div>
      </div>
      <HeatBar recent={m.recent} />
    </div>
  );
};

const ServiceStatusPage = () => {
  const { t } = useTranslation();
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(null);

  const refresh = async () => {
    try {
      setLoading(true);
      const res = await API.get('/api/service-status');
      if (res.data?.success) {
        setLines(res.data.data || []);
        setLastRefresh(new Date());
      } else {
        showError(res.data?.message || t('加载失败'));
      }
    } catch (err) {
      showError(err?.message || t('加载失败'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const iv = setInterval(refresh, 60000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div style={{ padding: '24px', maxWidth: 1200, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title heading={3}>{t('服务状态')}</Title>
          <Text type='tertiary'>
            {t('所有服务器线路与监测项目的实时运行状态。每条状态条为最近 60 次探测结果。')}
          </Text>
        </div>
        <Button
          icon={<RefreshCw size={14} />}
          onClick={refresh}
          loading={loading}
          theme='borderless'
        >
          {t('刷新')}
          {lastRefresh ? (
            <Text size='small' type='tertiary' style={{ marginLeft: 8 }}>
              {lastRefresh.toLocaleTimeString()}
            </Text>
          ) : null}
        </Button>
      </div>

      <Spin spinning={loading}>
        {lines.length === 0 && !loading ? (
          <Empty description={t('管理员尚未配置服务状态监测')} />
        ) : (
          lines.map((line) => {
            const overall = lineOverallStatus(line.monitors);
            return (
              <Card
                key={line.id}
                style={{ marginBottom: 16, borderLeft: `4px solid ${line.color || STATUS_COLOR[overall]}` }}
                headerStyle={{ paddingBottom: 0 }}
                title={
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Title heading={5} style={{ margin: 0 }}>
                      {line.name}
                    </Title>
                    <Tag
                      color={
                        overall === 1
                          ? 'green'
                          : overall === 2
                            ? 'orange'
                            : overall === 3
                              ? 'red'
                              : 'grey'
                      }
                      size='small'
                    >
                      {STATUS_LABEL[overall]}
                    </Tag>
                  </div>
                }
              >
                {line.description ? (
                  <Text type='tertiary' size='small'>
                    {line.description}
                  </Text>
                ) : null}
                {(!line.monitors || line.monitors.length === 0) && (
                  <Empty description={t('该线路暂无监测项')} />
                )}
                {(line.monitors || []).map((m) => (
                  <MonitorRow key={m.id} m={m} t={t} />
                ))}
              </Card>
            );
          })
        )}
      </Spin>
    </div>
  );
};

export default ServiceStatusPage;
