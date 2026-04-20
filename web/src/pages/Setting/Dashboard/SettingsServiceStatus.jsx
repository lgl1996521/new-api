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
import {
  Button,
  Form,
  Modal,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  Select,
  Popconfirm,
} from '@douyinfe/semi-ui';
import { API, showError, showSuccess } from '../../../helpers';
import { useTranslation } from 'react-i18next';

const { Title, Text } = Typography;

const METHOD_OPTIONS = [
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'HEAD', value: 'HEAD' },
];

const STATUS_LABEL = {
  0: '未知',
  1: '正常',
  2: '性能下降',
  3: '不可用',
};
const STATUS_COLOR = {
  0: 'grey',
  1: 'green',
  2: 'orange',
  3: 'red',
};

export default function SettingsServiceStatus(props) {
  const { t } = useTranslation();
  const [lines, setLines] = useState([]);
  const [monitors, setMonitors] = useState([]);
  const [loading, setLoading] = useState(false);

  const [lineModal, setLineModal] = useState({ visible: false, record: null });
  const [monitorModal, setMonitorModal] = useState({ visible: false, record: null });

  const loadLines = async () => {
    try {
      const res = await API.get('/api/service-status/admin/lines');
      if (res.data?.success) setLines(res.data.data || []);
      else showError(res.data?.message || t('加载失败'));
    } catch (e) {
      showError(t('加载失败'));
    }
  };
  const loadMonitors = async () => {
    try {
      const res = await API.get('/api/service-status/admin/monitors');
      if (res.data?.success) setMonitors(res.data.data || []);
      else showError(res.data?.message || t('加载失败'));
    } catch (e) {
      showError(t('加载失败'));
    }
  };

  const refresh = async () => {
    setLoading(true);
    await Promise.all([loadLines(), loadMonitors()]);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, []);

  const saveLine = async (values) => {
    try {
      const payload = { ...values, sort_order: parseInt(values.sort_order || 0) };
      if (lineModal.record?.id) {
        await API.put(`/api/service-status/admin/lines/${lineModal.record.id}`, payload);
      } else {
        await API.post('/api/service-status/admin/lines', payload);
      }
      showSuccess(t('保存成功'));
      setLineModal({ visible: false, record: null });
      await loadLines();
    } catch (e) {
      showError(e?.message || t('保存失败'));
    }
  };

  const deleteLine = async (id) => {
    try {
      await API.delete(`/api/service-status/admin/lines/${id}`);
      showSuccess(t('删除成功'));
      await refresh();
    } catch (e) {
      showError(t('删除失败'));
    }
  };

  const saveMonitor = async (values) => {
    try {
      const payload = {
        ...values,
        line_id: parseInt(values.line_id),
        expected_status: parseInt(values.expected_status || 200),
        timeout_ms: parseInt(values.timeout_ms || 10000),
        interval_sec: parseInt(values.interval_sec || 60),
        sort_order: parseInt(values.sort_order || 0),
      };
      if (monitorModal.record?.id) {
        await API.put(`/api/service-status/admin/monitors/${monitorModal.record.id}`, payload);
      } else {
        await API.post('/api/service-status/admin/monitors', payload);
      }
      showSuccess(t('保存成功'));
      setMonitorModal({ visible: false, record: null });
      await loadMonitors();
    } catch (e) {
      showError(e?.message || t('保存失败'));
    }
  };

  const deleteMonitor = async (id) => {
    try {
      await API.delete(`/api/service-status/admin/monitors/${id}`);
      showSuccess(t('删除成功'));
      await loadMonitors();
    } catch (e) {
      showError(t('删除失败'));
    }
  };

  const runProbe = async (id) => {
    try {
      const res = await API.post(`/api/service-status/admin/monitors/${id}/check`);
      if (res.data?.success) {
        showSuccess(t('探测完成'));
        await loadMonitors();
      } else {
        showError(res.data?.message || t('探测失败'));
      }
    } catch (e) {
      showError(t('探测失败'));
    }
  };

  const lineColumns = [
    { title: t('名称'), dataIndex: 'name' },
    { title: t('描述'), dataIndex: 'description' },
    {
      title: t('颜色'),
      dataIndex: 'color',
      render: (v) => (v ? <Tag style={{ background: v, color: '#fff' }}>{v}</Tag> : '-'),
    },
    { title: t('排序'), dataIndex: 'sort_order' },
    {
      title: t('启用'),
      dataIndex: 'enabled',
      render: (v) => (v ? <Tag color='green'>{t('启用')}</Tag> : <Tag color='grey'>{t('禁用')}</Tag>),
    },
    {
      title: t('操作'),
      render: (_, r) => (
        <Space>
          <Button size='small' onClick={() => setLineModal({ visible: true, record: r })}>
            {t('编辑')}
          </Button>
          <Popconfirm title={t('确认删除？关联监测项也会被删除')} onConfirm={() => deleteLine(r.id)}>
            <Button size='small' type='danger'>
              {t('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const monitorColumns = [
    { title: t('名称'), dataIndex: 'name' },
    {
      title: t('线路'),
      dataIndex: 'line_id',
      render: (v) => lines.find((l) => l.id === v)?.name || v,
    },
    { title: t('URL'), dataIndex: 'url', render: (v) => <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 260 }}>{v}</Text> },
    { title: t('间隔(s)'), dataIndex: 'interval_sec' },
    {
      title: t('最新状态'),
      dataIndex: 'last_status',
      render: (v) => <Tag color={STATUS_COLOR[v] || 'grey'}>{t(STATUS_LABEL[v] || '未知')}</Tag>,
    },
    { title: t('延迟(ms)'), dataIndex: 'last_latency_ms' },
    {
      title: t('启用'),
      dataIndex: 'enabled',
      render: (v) => (v ? <Tag color='green'>{t('启用')}</Tag> : <Tag color='grey'>{t('禁用')}</Tag>),
    },
    {
      title: t('操作'),
      render: (_, r) => (
        <Space>
          <Button size='small' onClick={() => runProbe(r.id)}>
            {t('立即探测')}
          </Button>
          <Button size='small' onClick={() => setMonitorModal({ visible: true, record: r })}>
            {t('编辑')}
          </Button>
          <Popconfirm title={t('确认删除？')} onConfirm={() => deleteMonitor(r.id)}>
            <Button size='small' type='danger'>
              {t('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Title heading={5}>{t('服务状态监测')}</Title>
      <Text type='tertiary'>
        {t('内建监测：按线路分组管理监测项，定时探测并在公开状态页展示。')}
      </Text>
      <Tabs type='line' defaultActiveKey='lines' style={{ marginTop: 12 }}>
        <Tabs.TabPane tab={t('服务器线路')} itemKey='lines'>
          <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
            <Button theme='solid' onClick={() => setLineModal({ visible: true, record: {} })}>
              {t('新增线路')}
            </Button>
          </div>
          <Table
            dataSource={lines}
            columns={lineColumns}
            pagination={false}
            rowKey='id'
            loading={loading}
            size='small'
          />
        </Tabs.TabPane>
        <Tabs.TabPane tab={t('监测项')} itemKey='monitors'>
          <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
            <Button theme='solid' onClick={() => setMonitorModal({ visible: true, record: {} })}>
              {t('新增监测项')}
            </Button>
          </div>
          <Table
            dataSource={monitors}
            columns={monitorColumns}
            pagination={false}
            rowKey='id'
            loading={loading}
            size='small'
          />
        </Tabs.TabPane>
      </Tabs>

      {lineModal.visible && (
        <Modal
          title={lineModal.record?.id ? t('编辑线路') : t('新增线路')}
          visible
          onCancel={() => setLineModal({ visible: false, record: null })}
          footer={null}
        >
          <Form
            initValues={{
              name: '',
              description: '',
              color: '',
              icon: '',
              sort_order: 0,
              enabled: true,
              ...lineModal.record,
            }}
            onSubmit={saveLine}
          >
            <Form.Input field='name' label={t('名称')} rules={[{ required: true }]} />
            <Form.Input field='description' label={t('描述')} />
            <Form.Input field='color' label={t('颜色 (CSS)')} placeholder='#22c55e' />
            <Form.Input field='icon' label={t('图标 (可选)')} />
            <Form.InputNumber field='sort_order' label={t('排序 (倒序)')} min={0} />
            <Form.Switch field='enabled' label={t('启用')} />
            <Space>
              <Button htmlType='submit' theme='solid' type='primary'>
                {t('保存')}
              </Button>
              <Button onClick={() => setLineModal({ visible: false, record: null })}>
                {t('取消')}
              </Button>
            </Space>
          </Form>
        </Modal>
      )}

      {monitorModal.visible && (
        <Modal
          title={monitorModal.record?.id ? t('编辑监测项') : t('新增监测项')}
          visible
          onCancel={() => setMonitorModal({ visible: false, record: null })}
          footer={null}
          size='large'
        >
          <Form
            initValues={{
              name: '',
              description: '',
              line_id: lines[0]?.id,
              model_tag: '',
              method: 'GET',
              url: '',
              headers: '',
              body: '',
              expected_status: 200,
              timeout_ms: 10000,
              interval_sec: 60,
              sort_order: 0,
              enabled: true,
              ...monitorModal.record,
            }}
            onSubmit={saveMonitor}
          >
            <Form.Input field='name' label={t('名称')} rules={[{ required: true }]} />
            <Form.Input field='description' label={t('描述')} />
            <Form.Select field='line_id' label={t('所属线路')} rules={[{ required: true }]}>
              {lines.map((l) => (
                <Select.Option key={l.id} value={l.id}>
                  {l.name}
                </Select.Option>
              ))}
            </Form.Select>
            <Form.Input field='model_tag' label={t('模型标签 (可选)')} />
            <Form.Select field='method' label={t('请求方法')} optionList={METHOD_OPTIONS} />
            <Form.Input field='url' label='URL' rules={[{ required: true }]} placeholder='https://...' />
            <Form.TextArea
              field='headers'
              label={t('请求头 (JSON)')}
              placeholder='{"Authorization":"Bearer xxx"}'
              autosize={{ minRows: 2, maxRows: 4 }}
            />
            <Form.TextArea
              field='body'
              label={t('请求体 (可选)')}
              autosize={{ minRows: 2, maxRows: 4 }}
            />
            <Form.InputNumber field='expected_status' label={t('期望状态码')} min={100} max={599} />
            <Form.InputNumber field='timeout_ms' label={t('超时 (ms)')} min={500} max={60000} step={500} />
            <Form.InputNumber field='interval_sec' label={t('探测间隔 (s)')} min={10} max={3600} />
            <Form.InputNumber field='sort_order' label={t('排序 (倒序)')} min={0} />
            <Form.Switch field='enabled' label={t('启用')} />
            <Space>
              <Button htmlType='submit' theme='solid' type='primary'>
                {t('保存')}
              </Button>
              <Button onClick={() => setMonitorModal({ visible: false, record: null })}>
                {t('取消')}
              </Button>
            </Space>
          </Form>
        </Modal>
      )}
    </>
  );
}
