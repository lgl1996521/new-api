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

import React, { useContext, useEffect, useState } from 'react';
import { Button, Typography, Spin } from '@douyinfe/semi-ui';
import { API, showError, copy, showSuccess } from '../../helpers';
import { useIsMobile } from '../../hooks/common/useIsMobile';
import { StatusContext } from '../../context/Status';
import { useActualTheme } from '../../context/Theme';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import NoticeModal from '../../components/layout/NoticeModal';
import PackageShowcase from './PackageShowcase';
import {
  Claude,
  OpenAI,
  Gemini,
  DeepSeek,
  Qwen,
} from '@lobehub/icons';

const { Text } = Typography;

// 浮动动画样式
const floatStyles = `
  @keyframes home-float-a {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-12px); }
  }
  @keyframes home-float-b {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-8px); }
  }
  @keyframes home-float-c {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-16px); }
  }
  .home-hero-grid {
    background-image:
      linear-gradient(to right, rgb(229, 231, 235) 1px, transparent 1px),
      linear-gradient(to bottom, rgb(229, 231, 235) 1px, transparent 1px);
    background-size: 36px 36px;
  }
  .dark .home-hero-grid {
    background-image:
      linear-gradient(to right, rgb(31, 41, 55) 1px, transparent 1px),
      linear-gradient(to bottom, rgb(31, 41, 55) 1px, transparent 1px);
  }
`;

// 公告横幅组件
const AnnouncementBanner = ({ visible, onClose }) => {
  if (!visible) return null;
  return (
    <div className="relative flex w-full items-center justify-center gap-3 border-b border-emerald-100 bg-emerald-50/80 px-6 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/40">
      <div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-emerald-400">
        <svg className="h-3 w-3 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M9 17C9 17 16 18 19 21H20C20.5523 21 21 20.5523 21 20V13.937C21.8626 13.715 22.5 12.9319 22.5 12C22.5 11.0681 21.8626 10.285 21 10.063V4C21 3.44772 20.5523 3 20 3H19C16 6 9 7 9 7H5C3.89543 7 3 7.89543 3 9V15C3 16.1046 3.89543 17 5 17H6L7 22H9V17ZM11 8.6612C11.6833 8.5146 12.5275 8.31193 13.4393 8.04373C15.1175 7.55014 17.25 6.77262 19 5.57458V18.4254C17.25 17.2274 15.1175 16.4499 13.4393 15.9563C12.5275 15.6881 11.6833 15.4854 11 15.3388V8.6612ZM5 9H9V15H5V9Z"/>
        </svg>
      </div>
      <p className="text-center text-sm text-emerald-800 dark:text-emerald-300">
        New API，平价 AI 编码中转站，为你提供极致稳定的服务。高效的模型转发，透明计费。
      </p>
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 flex h-6 w-6 cursor-pointer items-center justify-center text-emerald-400 transition-colors hover:text-emerald-600 dark:hover:text-emerald-300"
        aria-label="关闭公告横幅"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
          <path d="M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z"/>
        </svg>
      </button>
    </div>
  );
};

// 浮动图标组件
const FloatingIcon = ({ icon, label, top, left, animation, style }) => (
  <div
    className="absolute flex flex-col items-center"
    style={{ top, left, animation, ...style }}
  >
    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
      {icon}
    </div>
    <p className="mt-1 text-[9px] text-gray-400 dark:text-gray-500">{label}</p>
  </div>
);

// 浮动模型标签组件
const FloatingBadge = ({ icon, label, top, left, animation }) => (
  <span
    className="absolute hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200/60 bg-white/80 px-2.5 py-1 font-mono text-[10px] text-gray-500 sm:inline-flex dark:border-gray-700/60 dark:bg-gray-800/80 dark:text-gray-400"
    style={{ top, left, animation }}
  >
    {icon}
    <span>{label}</span>
  </span>
);

// 特性卡片组件
const FeatureCard = ({ icon, title, description, iconBg, iconColor }) => (
  <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
    <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>
      {icon}
    </div>
    <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
    <p className="text-sm leading-relaxed text-gray-500 dark:text-gray-400">{description}</p>
  </div>
);

// 步骤卡片组件
const StepCard = ({ number, icon, title, description }) => (
  <div className="flex flex-col items-center text-center">
    <div className="relative mb-5">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
        {icon}
      </div>
      <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-400 dark:bg-indigo-900/40 dark:text-indigo-300">
        {number.toString().padStart(2, '0')}
      </span>
    </div>
    <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
    <p className="text-sm leading-relaxed text-gray-500 dark:text-gray-400">{description}</p>
  </div>
);

const Home = () => {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const actualTheme = useActualTheme();
  const [homePageContentLoaded, setHomePageContentLoaded] = useState(false);
  const [homePageContent, setHomePageContent] = useState('');
  const [noticeVisible, setNoticeVisible] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);
  const isMobile = useIsMobile();
  const serverAddress = statusState?.status?.server_address || `${window.location.origin}`;

  const displayHomePageContent = async () => {
    setHomePageContent(localStorage.getItem('home_page_content') || '');
    const res = await API.get('/api/home_page_content');
    const { success, message, data } = res.data;
    if (success) {
      let content = data;
      if (!data.startsWith('https://')) {
        // marked.parse would go here if needed
        content = data;
      }
      setHomePageContent(content);
      localStorage.setItem('home_page_content', content);
    } else {
      showError(message);
      setHomePageContent('加载首页内容失败...');
    }
    setHomePageContentLoaded(true);
  };

  const handleCopyBaseURL = async () => {
    const ok = await copy(serverAddress);
    if (ok) {
      showSuccess(t('已复制到剪切板'));
    }
  };

  useEffect(() => {
    const checkNoticeAndShow = async () => {
      const lastCloseDate = localStorage.getItem('notice_close_date');
      const today = new Date().toDateString();
      if (lastCloseDate !== today) {
        try {
          const res = await API.get('/api/notice');
          const { success, data } = res.data;
          if (success && data && data.trim() !== '') {
            setNoticeVisible(true);
          }
        } catch (error) {
          console.error('获取公告失败:', error);
        }
      }
    };
    checkNoticeAndShow();
  }, []);

  useEffect(() => {
    displayHomePageContent();
  }, []);

  return (
    <div className="w-full overflow-x-hidden">
      <style>{floatStyles}</style>
      <NoticeModal
        visible={noticeVisible}
        onClose={() => setNoticeVisible(false)}
        isMobile={isMobile}
      />
      
      {homePageContentLoaded && homePageContent === '' ? (
        <div className="w-full overflow-x-hidden">
          {/* 公告横幅 */}
          <AnnouncementBanner 
            visible={bannerVisible} 
            onClose={() => setBannerVisible(false)} 
          />

          {/* Hero Section */}
          <section className="relative overflow-hidden bg-white dark:bg-gray-950 pt-14">
            {/* 网格背景 */}
            <div className="home-hero-grid pointer-events-none absolute inset-0" />
            
            {/* 渐变遮罩 */}
            <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(80% 70%, transparent 30%, white 100%)' }} />
            <div className="pointer-events-none absolute inset-0 hidden dark:block" style={{ background: 'linear-gradient(to right, rgb(3, 7, 18) 0%, transparent 14%, transparent 86%, rgb(3, 7, 18) 100%), linear-gradient(transparent 60%, rgb(3, 7, 18) 100%), radial-gradient(80% 70%, transparent 30%, rgb(3, 7, 18) 100%)' }} />
            
            {/* 装饰性模糊球 */}
            <div className="pointer-events-none absolute -top-40 right-0 h-[700px] w-[700px] rounded-full bg-teal-100/20 blur-3xl dark:bg-teal-900/10" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-[300px] w-[400px] rounded-full bg-slate-100/30 blur-3xl dark:bg-slate-800/20" />

            {/* 主要内容 */}
            <div className="relative z-10 mx-auto flex min-h-[78vh] max-w-7xl flex-col items-center justify-center gap-12 px-6 pb-12 pt-20 md:px-10 lg:flex-row lg:gap-16 lg:px-10 lg:pt-24 xl:px-20">
              
              {/* 左侧文字区 */}
              <div className="w-full max-w-[500px] flex-shrink-0">
                <h1 className="mb-4 text-5xl font-black leading-[1.1] tracking-tight text-gray-900 dark:text-white xl:text-[3.6rem]">
                  <span className="text-[#3abfbf]">AI API</span> 中转服务
                </h1>
                <p className="mb-3 text-lg font-semibold text-gray-500 dark:text-gray-300">
                  支持 Claude、OpenAI 全系列模型，代码编写更简单
                </p>
                <p className="mb-6 max-w-[440px] text-sm leading-relaxed text-gray-400 dark:text-gray-500">
                  全球节点加速，透明公开的模型定价，专为日常编码而设计，一键接入主流CLI及开发工具。
                </p>
                
                {/* 分割线 */}
                <div className="mb-8 h-0.5 w-8 bg-[#3abfbf]" />

                {/* CTA 按钮 */}
                <div className="mb-5 flex flex-wrap items-center gap-3">
                  <Link to="/console">
                    <button className="inline-flex whitespace-nowrap rounded-xl bg-[#3abfbf] px-8 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#2eadad]">
                      前往控制台
                    </button>
                  </Link>
                  <Link to="/pricing">
                    <button className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-6 py-3.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-800">
                      <svg className="h-4 w-4 text-gray-500" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM16.5 7.5L14 14L7.5 16.5L10 10L16.5 7.5ZM12 13C12.5523 13 13 12.5523 13 12C13 11.4477 12.5523 11 12 11C11.4477 11 11 11.4477 11 12C11 12.5523 11.4477 13 12 13Z" />
                      </svg>
                      模型广场
                    </button>
                  </Link>
                </div>

                {/* 帮助提示 */}
                <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600">
                    <span className="text-xs font-medium leading-none text-gray-400">?</span>
                  </div>
                  <p className="flex flex-wrap items-center gap-1">
                    <span>从未使用过中转API？请查看</span>
                    <Link to="/about" className="cursor-pointer font-semibold text-[#3abfbf] hover:text-[#2eadad] hover:underline">
                      新手入口
                    </Link>
                  </p>
                </div>
              </div>

              {/* 右侧浮动图标区 */}
              <div className="relative h-[360px] w-full max-w-[500px] flex-shrink-0 select-none sm:h-[420px] lg:h-[500px] lg:w-[500px]">
                {/* 中心模糊球 */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-100/30 blur-3xl dark:bg-teal-900/20" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-200/20 blur-xl dark:bg-teal-800/15" />

                {/* 浮动工具图标 */}
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-orange-400 to-orange-600" />}
                  label="Claude Code"
                  top="7%"
                  left="10%"
                  animation="6s ease-in-out 0s infinite normal none running home-float-a"
                />
                <FloatingIcon
                  icon={<OpenAI size={32} />}
                  label="Codex"
                  top="63%"
                  left="8%"
                  animation="7.5s ease-in-out 1s infinite normal none running home-float-b"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600" />}
                  label="Cursor"
                  top="10%"
                  left="70%"
                  animation="5.5s ease-in-out 0.5s infinite normal none running home-float-c"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600" />}
                  label="OpenClaw"
                  top="32%"
                  left="4%"
                  animation="8s ease-in-out 2s infinite normal none running home-float-a"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600" />}
                  label="Lobe Chat"
                  top="38%"
                  left="80%"
                  animation="6.5s ease-in-out 1.5s infinite normal none running home-float-b"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-400 to-violet-600" />}
                  label="ChatBox"
                  top="3%"
                  left="48%"
                  animation="7s ease-in-out 0.8s infinite normal none running home-float-c"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-rose-400 to-pink-600" />}
                  label="Cherry Studio"
                  top="70%"
                  left="68%"
                  animation="7s ease-in-out 0.8s infinite normal none running home-float-c"
                />
                <FloatingIcon
                  icon={<div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-blue-800" />}
                  label="VS Code"
                  top="80%"
                  left="22%"
                  animation="6s ease-in-out 2.5s infinite normal none running home-float-a"
                />

                {/* 浮动模型标签 */}
                <FloatingBadge
                  icon={<Claude size={14} />}
                  label="claude-opus-4"
                  top="22%"
                  left="30%"
                  animation="8s ease-in-out 0.3s infinite normal none running home-float-c"
                />
                <FloatingBadge
                  icon={<Claude size={14} />}
                  label="claude-sonnet-4"
                  top="40%"
                  left="17%"
                  animation="7s ease-in-out 1.8s infinite normal none running home-float-a"
                />
                <FloatingBadge
                  icon={<OpenAI size={14} />}
                  label="gpt-4o"
                  top="34%"
                  left="58%"
                  animation="6s ease-in-out 0.6s infinite normal none running home-float-b"
                />
                <FloatingBadge
                  icon={<OpenAI size={14} />}
                  label="gpt-4.1"
                  top="63%"
                  left="36%"
                  animation="7.5s ease-in-out 2.2s infinite normal none running home-float-c"
                />
                <FloatingBadge
                  icon={<Gemini size={14} />}
                  label="gemini-2.5-pro"
                  top="89%"
                  left="39%"
                  animation="6.8s ease-in-out 1.1s infinite normal none running home-float-b"
                />
              </div>
            </div>
          </section>

          {/* 特性区 */}
          <section id="features" className="relative w-full overflow-hidden bg-white px-4 py-20 dark:bg-gray-950">
            <div className="pointer-events-none absolute left-[10%] top-10 h-40 w-40 rounded-full bg-teal-50 blur-3xl dark:bg-teal-900/20" />
            <div className="pointer-events-none absolute bottom-0 right-[12%] h-48 w-48 rounded-full bg-indigo-50/80 blur-3xl dark:bg-indigo-900/20" />

            <div className="mx-auto max-w-5xl">
              <h2 className="mb-3 text-center text-3xl font-bold text-gray-900 dark:text-white">
                为什么选择 New API？
              </h2>
              <p className="mx-auto mb-14 max-w-xl text-center text-gray-500 dark:text-gray-400">
                聚合并分发 AI 模型的统一网关，让每一次调用都高效、稳定、经济
              </p>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M19.3788 15.1057C20.9258 11.4421 19.5373 7.11431 16.0042 5.0745C13.4511 3.60046 10.4232 3.69365 8.03452 5.0556L7.04216 3.31879C10.028 1.61639 13.8128 1.4999 17.0042 3.34245C21.4949 5.93513 23.2139 11.4848 21.1217 16.112L22.4635 16.8867L18.2984 19.1008L18.1334 14.3867L19.3788 15.1057ZM4.62961 8.89968C3.08263 12.5633 4.47116 16.8911 8.00421 18.9309C10.5573 20.4049 13.5851 20.3118 15.9737 18.9499L16.9661 20.6867C13.9803 22.389 10.1956 22.5055 7.00421 20.663C2.51357 18.0703 0.794565 12.5206 2.88672 7.89342L1.54492 7.11873L5.70999 4.90463L5.87505 9.61873L4.62961 8.89968ZM13.4184 14.8311L10.59 12.0027L7.76157 14.8311L6.34736 13.4169L10.59 9.17428L13.4184 12.0027L16.2469 9.17428L17.6611 10.5885L13.4184 14.8311Z"/></svg>}
                  title="一键接入"
                  description="一键将密钥导入Claude Code、Cursor等工具，助力您轻松上手。"
                  iconBg="text-indigo-500 bg-indigo-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-teal-500" fill="currentColor" viewBox="0 0 24 24"><path d="M10.9042 2.10025L20.8037 3.51446L22.2179 13.414L13.0255 22.6063C12.635 22.9969 12.0019 22.9969 11.6113 22.6063L1.71184 12.7069C1.32131 12.3163 1.32131 11.6832 1.71184 11.2926L10.9042 2.10025ZM11.6113 4.22157L3.83316 11.9997L12.3184 20.485L20.0966 12.7069L19.036 5.28223L11.6113 4.22157ZM13.7327 10.5855C12.9516 9.80448 12.9516 8.53815 13.7327 7.7571C14.5137 6.97606 15.78 6.97606 16.5611 7.7571C17.3421 8.53815 17.3421 9.80448 16.5611 10.5855C15.78 11.3666 14.5137 11.3666 13.7327 10.5855Z"/></svg>}
                  title="更低的价格"
                  description="以极具竞争力的价格访问顶级模型，无隐藏费用，按量付费。"
                  iconBg="text-teal-500 bg-teal-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-orange-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 1L20.2169 2.82598C20.6745 2.92766 21 3.33347 21 3.80217V13.7889C21 15.795 19.9974 17.6684 18.3282 18.7812L12 23L5.6718 18.7812C4.00261 17.6684 3 15.795 3 13.7889V3.80217C3 3.33347 3.32553 2.92766 3.78307 2.82598L12 1ZM12 3.04879L5 4.60434V13.7889C5 15.1263 5.6684 16.3752 6.7812 17.1171L12 20.5963L17.2188 17.1171C18.3316 16.3752 19 15.1263 19 13.7889V4.60434L12 3.04879ZM16.4524 8.22183L17.8666 9.63604L11.5026 16L7.25999 11.7574L8.67421 10.3431L11.5019 13.1709L16.4524 8.22183Z"/></svg>}
                  title="高稳定性"
                  description="企业级后端集群，多渠道支持与自动维护机制，为长时间编码会话保驾护航。"
                  iconBg="text-orange-500 bg-orange-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4ZM15.8329 7.33748C16.0697 7.17128 16.3916 7.19926 16.5962 7.40381C16.8002 7.60784 16.8267 7.92955 16.6587 8.16418C14.479 11.2095 13.2796 12.8417 13.0607 13.0607C12.4749 13.6464 11.5251 13.6464 10.9393 13.0607C10.3536 12.4749 10.3536 11.5251 10.9393 10.9393C11.3126 10.5661 12.9438 9.36549 15.8329 7.33748ZM17.5 11C18.0523 11 18.5 11.4477 18.5 12C18.5 12.5523 18.0523 13 17.5 13C16.9477 13 16.5 12.5523 16.5 12C16.5 11.4477 16.9477 11 17.5 11ZM6.5 11C7.05228 11 7.5 11.4477 7.5 12C7.5 12.5523 7.05228 13 6.5 13C5.94772 13 5.5 12.5523 5.5 12C5.5 11.4477 5.94772 11 6.5 11Z"/></svg>}
                  title="集中管理"
                  description="通过统一控制台管理所有 API 密钥、用量与账单，一站式掌控全局。"
                  iconBg="text-indigo-500 bg-indigo-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-teal-500" fill="currentColor" viewBox="0 0 24 24"><path d="M13 9H21L11 24V15H4L13 0V9ZM11 11V7.22063L7.53238 13H13V17.3944L17.263 11H11Z"/></svg>}
                  title="超低延迟"
                  description="优化线路与多节点部署，为您的请求提供极致低延迟的响应速度。"
                  iconBg="text-teal-500 bg-teal-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-orange-500" fill="currentColor" viewBox="0 0 24 24"><path d="M2 12H4V21H2V12ZM5 14H7V21H5V14ZM16 8H18V21H16V8ZM19 10H21V21H19V10ZM9 2H11V21H9V2ZM12 4H14V21H12V4Z"/></svg>}
                  title="详细数据分析"
                  description="按模型、接口、时间段追踪用量，丰富的分析看板助您精准掌握每一次调用。"
                  iconBg="text-orange-500 bg-orange-50"
                />
              </div>
            </div>
          </section>

          {/* 三步开始区 */}
          <section className="w-full bg-gray-50/60 px-4 py-20 dark:bg-gray-900/60">
            <div className="mx-auto max-w-5xl">
              <h2 className="mb-3 text-center text-3xl font-bold text-gray-900 dark:text-white">
                三步即可开始
              </h2>
              <p className="mx-auto mb-14 max-w-md text-center text-gray-500 dark:text-gray-400">
                接入 New API 极其简单，最快 3 分钟即可开始编码
              </p>

              <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
                <StepCard
                  number={1}
                  icon={<svg className="h-6 w-6 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M14 14.252V16.3414C13.3744 16.1203 12.7013 16 12 16C8.68629 16 6 18.6863 6 22H4C4 17.5817 7.58172 14 12 14C12.6906 14 13.3608 14.0875 14 14.252ZM12 13C8.685 13 6 10.315 6 7C6 3.685 8.685 1 12 1C15.315 1 18 3.685 18 7C18 10.315 15.315 13 12 13ZM12 11C14.21 11 16 9.21 16 7C16 4.79 14.21 3 12 3C9.79 3 8 4.79 8 7C8 9.21 9.79 11 12 11ZM18 17V14H20V17H23V19H20V22H18V19H15V17H18Z"/></svg>}
                  title="注册账号"
                  description="免费注册，立即获得测试额度开始体验。"
                />
                <StepCard
                  number={2}
                  icon={<svg className="h-6 w-6 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M10.7577 11.8281L18.6066 3.97919L20.0208 5.3934L18.6066 6.80761L21.0815 9.28249L19.6673 10.6967L17.1924 8.22183L15.7782 9.63604L17.8995 11.7574L16.4853 13.1716L14.364 11.0503L12.1719 13.2423C13.4581 15.1837 13.246 17.8251 11.5355 19.5355C9.58291 21.4882 6.41709 21.4882 4.46447 19.5355C2.51184 17.5829 2.51184 14.4171 4.46447 12.4645C6.17493 10.754 8.81633 10.5419 10.7577 11.8281ZM10.1213 18.1213C11.2929 16.9497 11.2929 15.0503 10.1213 13.8787C8.94975 12.7071 7.05025 12.7071 5.87868 13.8787C4.70711 15.0503 4.70711 16.9497 5.87868 18.1213C7.05025 19.2929 8.94975 19.2929 10.1213 18.1213Z"/></svg>}
                  title="获取 API 密钥"
                  description="在控制台一键创建密钥，支持多密钥管理与模型分配。"
                />
                <StepCard
                  number={3}
                  icon={<svg className="h-6 w-6 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12L18.3431 17.6569L16.9289 16.2426L21.1716 12L16.9289 7.75736L18.3431 6.34315L24 12ZM2.82843 12L7.07107 16.2426L5.65685 17.6569L0 12L5.65685 6.34315L7.07107 7.75736L2.82843 12ZM9.78845 21H7.66009L14.2116 3H16.3399L9.78845 21Z"/></svg>}
                  title="替换 Base URL"
                  description="将原有配置中的 BASE URL 替换为 New API 地址，无需其他改动。"
                />
              </div>
            </div>
          </section>

          {/* 企业服务区 */}
          <section className="w-full bg-white px-4 py-20 dark:bg-gray-950">
            <div className="mx-auto max-w-5xl">
              <div className="mb-14 text-center">
                <span className="mb-4 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-500 dark:bg-indigo-900/40 dark:text-indigo-300">
                  企业服务支持
                </span>
                <h2 className="mb-3 text-3xl font-bold text-gray-900 dark:text-white">
                  为企业量身定制
                </h2>
                <p className="mx-auto max-w-md text-gray-500 dark:text-gray-400">
                  专属支持、团队管理、发票开具，让您的企业接入无后顾之忧
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4Z"/></svg>}
                  title="团队管理"
                  description="多成员协作，细粒度权限控制，统一账单结算。"
                  iconBg="text-indigo-500 bg-indigo-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-teal-500" fill="currentColor" viewBox="0 0 24 24"><path d="M9 12V17H15V12H9ZM3 2H21V22H3V2ZM5 4V8H9V4H5ZM5 10V14H9V10H5ZM5 16V20H9V16H5ZM15 4V8H19V4H15ZM15 10V14H19V10H15ZM15 16V20H19V16H15Z"/></svg>}
                  title="发票开具"
                  description="正规发票，快速开具，支持多种发票类型。"
                  iconBg="text-teal-500 bg-teal-50"
                />
                <FeatureCard
                  icon={<svg className="h-5 w-5 text-orange-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM5 12H7C7 14.7614 9.23858 17 12 17V19C8.13401 19 5 15.866 5 12ZM14.5 9C13.6716 9 13 8.32843 13 7.5C13 6.67157 13.6716 6 14.5 6C15.3284 6 16 6.67157 16 7.5C16 8.32843 15.3284 9 14.5 9ZM9.5 9C8.67157 9 8 8.32843 8 7.5C8 6.67157 8.67157 6 9.5 6C10.3284 6 11 6.67157 11 7.5C11 8.32843 10.3284 9 9.5 9Z"/></svg>}
                  title="专属支持"
                  description="技术顾问一对一对接，快速响应企业需求。"
                  iconBg="text-orange-500 bg-orange-50"
                />
              </div>

              <div className="mt-10 text-center">
                <Link to="/console">
                  <button className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-600">
                    联系商务
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3"/></svg>
                  </button>
                </Link>
              </div>
            </div>
          </section>

          {/* CTA区 */}
          <section className="w-full bg-gradient-to-r from-slate-50 to-teal-50/60 px-4 py-20 dark:from-gray-900 dark:to-gray-800">
            <div className="mx-auto max-w-3xl text-center">
              <h2 className="mb-4 text-3xl font-bold text-gray-900 dark:text-white">
                准备好开始了吗？
              </h2>
              <p className="mb-8 text-gray-500 dark:text-gray-400">
                立即加入，体验高效稳定的 AI 模型转发服务
              </p>
              <div className="flex flex-wrap justify-center gap-4">
                <Link to="/register">
                  <button className="inline-flex whitespace-nowrap rounded-xl bg-[#3abfbf] px-8 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#2eadad]">
                    免费注册账号
                  </button>
                </Link>
                <Link to="/pricing">
                  <button className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-6 py-3.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
                    浏览模型广场
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3"/></svg>
                  </button>
                </Link>
              </div>
            </div>
          </section>

          {/* 套餐展示 */}
          <PackageShowcase />
        </div>
      ) : (
        <div className="overflow-x-hidden w-full">
          {homePageContent.startsWith('https://') ? (
            <iframe
              src={homePageContent}
              className="w-full h-screen border-none"
            />
          ) : (
            <div
              className="mt-[60px]"
              dangerouslySetInnerHTML={{ __html: homePageContent }}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default Home;
