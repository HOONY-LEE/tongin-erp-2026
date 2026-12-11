import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate } from 'react-router-dom';
import { ChevronLeft, Settings, type LucideIcon } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import { AppSettings } from './AppSettings';
import s from './planner.module.css';

export interface ShellTab {
  key: string;
  path: string;
  icon: LucideIcon;
  label: string;
}

/**
 * 통인 FIELD 화면 틀 — 플래너·현장 작업팀이 같이 쓴다.
 * 태블릿은 위 머리줄에 글자 메뉴, 폰은 앱처럼 아래 탭(맨 끝은 설정).
 * 상세 화면(back 있음)에서는 폰 머리줄 왼쪽에 '뒤로'가 나온다.
 */
export function AppShell({
  tabs,
  current,
  back,
  headerExtra,
}: {
  tabs: ShellTab[];
  current: string;
  /** 상세 화면이면 돌아갈 주소 */
  back?: string;
  /** 머리줄 오른쪽, 내 이름 앞(출퇴근 단추 등) */
  headerExtra?: ReactNode;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const name = user?.employeeName ?? user?.loginId ?? '';
  const currentTab = tabs.find((x) => x.key === current);

  return (
    <div className={s.root}>
      <header className={s.header}>
        {back ? (
          <button
            type="button"
            className={`${s.iconBtn} ${s.phoneOnly}`}
            onClick={() => navigate(back)}
            aria-label={t('plan.back')}
          >
            <ChevronLeft size={26} />
          </button>
        ) : null}
        <button
          type="button"
          className={`${s.brand} ${back ? s.tabletUp : ''}`}
          onClick={() => navigate('/')}
          aria-label={t('plan.appName')}
        >
          <span className={s.brandMark}>통</span>
          <span className={s.brandName}>{t('plan.appName')}</span>
        </button>

        <nav className={s.nav} aria-label={t('plan.nav.menu')}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={s.navItem}
              aria-current={current === tab.key ? 'page' : undefined}
              onClick={() => navigate(tab.path)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <span className={`${s.headerTitle} ${s.phoneOnly}`}>
          {current === tabs[0]?.key || !currentTab ? t('plan.appName') : currentTab.label}
        </span>

        {headerExtra}
        <button
          type="button"
          className={s.me}
          onClick={() => setSettings(true)}
          aria-label={`${name} — ${t('plan.nav.settings')}`}
        >
          <span className={s.avatar}>{name.slice(0, 1)}</span>
          <span className={s.meName}>
            {name} {t('plan.helloSuffix')}
          </span>
        </button>
      </header>

      <main className={s.main}>
        {!online && <div className={s.offline}>{t('plan.offline')}</div>}
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <nav className={s.tabbar} aria-label={t('plan.nav.menu')}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={s.tabbarItem}
            aria-current={current === tab.key ? 'page' : undefined}
            onClick={() => navigate(tab.path)}
          >
            <tab.icon size={23} />
            {tab.label}
          </button>
        ))}
        <button type="button" className={s.tabbarItem} onClick={() => setSettings(true)}>
          <Settings size={23} />
          {t('plan.nav.settings')}
        </button>
      </nav>

      {settings && <AppSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
