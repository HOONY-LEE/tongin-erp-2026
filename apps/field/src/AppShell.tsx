import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate } from 'react-router-dom';
import { ChevronLeft, Settings, type LucideIcon } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import { AppSettings } from './AppSettings';
import { SIDEBAR_Q, useMediaQuery } from './ui/useMediaQuery';
import s from './planner.module.css';

export interface ShellTab {
  key: string;
  path: string;
  icon: LucideIcon;
  label: string;
}

/**
 * 통인 FIELD 화면 틀 — 플래너·현장 작업팀이 같이 쓴다.
 * 태블릿 가로는 왼쪽 사이드바, 태블릿 세로는 위 머리줄에 글자 메뉴, 폰은 앱처럼 아래 탭(맨 끝은 설정).
 * 페이지 이름(타이틀)은 따로 띄우지 않는다 — 메뉴에서 지금 화면이 표시된다.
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
  const sidebar = useMediaQuery(SIDEBAR_Q);

  const logo = (extra = '') => (
    <button
      type="button"
      className={`${s.brand} ${extra}`}
      onClick={() => navigate('/')}
      aria-label={t('plan.appName')}
    >
      <img className={s.brandLogo} src="/brand/tongin-logo-color.png" alt="" />
    </button>
  );
  const me = (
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
  );

  return (
    <div className={s.root}>
      {sidebar ? (
        /* 태블릿 가로(그리고 PC) — 왼쪽 사이드바 */
        <aside className={s.sidebar}>
          {logo(s.sidebarBrand)}
          <nav className={s.sideNav} aria-label={t('plan.nav.menu')}>
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={s.sideItem}
                aria-current={current === tab.key ? 'page' : undefined}
                onClick={() => navigate(tab.path)}
              >
                <tab.icon size={22} />
                {tab.label}
              </button>
            ))}
          </nav>
          <div className={s.sideFoot}>
            {headerExtra}
            {me}
          </div>
        </aside>
      ) : (
        /* 태블릿 세로 — 위 머리줄, 폰 — 위 머리줄 + 아래 탭 */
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
          {logo(back ? s.tabletUp : '')}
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
          <span className={`${s.spacer} ${s.phoneOnly}`} />
          {headerExtra}
          {me}
        </header>
      )}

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
