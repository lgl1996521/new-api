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
import { Card, Typography, Tag, Button, Spin } from '@douyinfe/semi-ui';
import { API } from '../../helpers';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const { Title, Text } = Typography;

const formatCurrency = (amount, currency) => {
  const code = (currency || 'CNY').toUpperCase();
  try {
    return new Intl.NumberFormat(code === 'CNY' ? 'zh-CN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch (e) {
    return `${amount} ${code}`;
  }
};

const durationLabel = (unit, value, customSeconds, t) => {
  if (unit === 'custom') {
    const days = Math.max(1, Math.round((customSeconds || 0) / 86400));
    return `${days} ${t('天')}`;
  }
  const unitLabel =
    unit === 'day'
      ? t('天')
      : unit === 'week'
        ? t('周')
        : unit === 'month'
          ? t('月')
          : unit === 'year'
            ? t('年')
            : unit;
  return `${value || 1} ${unitLabel}`;
};

const PackageShowcase = () => {
  const { t } = useTranslation();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await API.get('/api/subscription/public_plans');
        if (res.data?.success) {
          setPlans(res.data.data || []);
        }
      } catch (err) {
        // ignore silently on homepage
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className='w-full flex justify-center py-10'>
        <Spin />
      </div>
    );
  }

  if (!plans || plans.length === 0) return null;

  return (
    <div className='w-full border-t border-semi-color-border py-16 px-4'>
      <div className='max-w-6xl mx-auto'>
        <div className='text-center mb-10'>
          <Title heading={2}>{t('套餐价格')}</Title>
          <Text type='tertiary'>
            {t('选择适合你的订阅方案，升级后即可获得对应配额与服务。')}
          </Text>
        </div>
        <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'>
          {plans.map((p) => (
            <Card
              key={p.id}
              shadows='hover'
              headerLine={false}
              header={
                <div className='flex flex-col gap-2'>
                  <Title heading={4} style={{ margin: 0 }}>
                    {p.title}
                  </Title>
                  {p.subtitle ? (
                    <Text type='tertiary' size='small'>
                      {p.subtitle}
                    </Text>
                  ) : null}
                </div>
              }
            >
              <div className='flex items-end gap-2 mb-3'>
                <Title heading={2} style={{ margin: 0 }}>
                  {formatCurrency(p.price_amount, p.currency)}
                </Title>
                <Text type='tertiary'>
                  / {durationLabel(p.duration_unit, p.duration_value, p.custom_seconds, t)}
                </Text>
              </div>
              <div className='flex flex-wrap gap-2 mb-4'>
                {p.total_amount ? (
                  <Tag color='blue' size='small'>
                    {t('总额度')}: {p.total_amount}
                  </Tag>
                ) : null}
                {p.quota_reset_period && p.quota_reset_period !== 'never' ? (
                  <Tag color='green' size='small'>
                    {t('配额周期')}: {p.quota_reset_period}
                  </Tag>
                ) : null}
              </div>
              <Link to='/console/topup'>
                <Button theme='solid' type='primary' block>
                  {t('立即购买')}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PackageShowcase;
