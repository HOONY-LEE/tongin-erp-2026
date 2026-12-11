import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ClipboardList, Home, Settings } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import { PlannerDataProvider } from './PlannerData';
import { PlannerSettings } from './PlannerSettings';
import s from './planner.module.css';

const TABS = [
  { key: 'home', path: '/', icon: Home },
  { key: 'leads', path: '/leads', icon: ClipboardList },
  { key: 'calendar', path: '/calendar', icon: CalendarDays },
] as const;

/**
 * 플래너(견적사원) 앱 셸.
 * 옛 플래너 앱의 큰 틀을 따른다 — 태블릿은 위 머리줄에 글자 메뉴(홈·견적관리·캘린더),
 * 폰은 앱처럼 아래 탭. 견적 내용은 CS works와 같은 데이터라 여기서 고친 것이 곧 CS works에 보인다.
 */
export default function PlannerLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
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

  const current =
    pathname === '/' ? 'home' : pathname.startsWith('/calendar') ? 'calendar' : 'leads';
  const inDetail = /^\/leads\/.+/.test(pathname);
  const name = user?.employeeName ?? user?.loginId ?? '';

  return (
    <PlannerDataProvider>
      <div className={s.root}>
        <header className={s.header}>
          {inDetail ? (
            <button
              type="button"
              className={`${s.iconBtn} ${s.phoneOnly}`}
              onClick={() => navigate('/leads')}
              aria-label={t('plan.back')}
            >
              <ChevronLeft size={26} />
            </button>
          ) : null}
          <button
            type="button"
            className={`${s.brand} ${inDetail ? s.tabletUp : ''}`}
            onClick={() => navigate('/')}
            aria-label={t('plan.appName')}
          >
            <span className={s.brandMark}>통</span>
            <span className={s.brandName}>{t('plan.appName')}</span>
          </button>

          <nav className={s.nav} aria-label={t('plan.nav.menu')}>
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={s.navItem}
                aria-current={current === tab.key ? 'page' : undefined}
                onClick={() => navigate(tab.path)}
              >
                {t(`plan.nav.${tab.key}`)}
              </button>
            ))}
          </nav>
          <span className={`${s.headerTitle} ${s.phoneOnly}`}>
            {current === 'home' ? t('plan.appName') : t(`plan.nav.${current}`)}
          </span>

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
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={s.tabbarItem}
              aria-current={current === tab.key ? 'page' : undefined}
              onClick={() => navigate(tab.path)}
            >
              <tab.icon size={23} />
              {t(`plan.nav.${tab.key}`)}
            </button>
          ))}
          <button type="button" className={s.tabbarItem} onClick={() => setSettings(true)}>
            <Settings size={23} />
            {t('plan.nav.settings')}
          </button>
        </nav>

        {settings && <PlannerSettings onClose={() => setSettings(false)} />}
      </div>
    </PlannerDataProvider>
  );
}
