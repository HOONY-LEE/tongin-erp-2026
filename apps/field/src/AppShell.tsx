import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import { AppSettings } from './AppSettings';
import { PORTRAIT_Q, SIDEBAR_Q, useMediaQuery } from './ui/useMediaQuery';
import s from './planner.module.css';

const SIDE_KEY = 'field.sideCollapsed';

export interface ShellTab {
  key: string;
  path: string;
  icon: LucideIcon;
  label: string;
}

/**
 * 통인 FIELD 화면 틀 — 플래너·현장 작업팀이 같이 쓴다.
 * 태블릿(가로·세로)은 왼쪽 사이드바.
 * 폰은 위쪽 줄(왼쪽 둥근 뒤로 · 가운데 메뉴 이름 · 오른쪽 둥근 설정, 스크롤하면 같이 올라감)과
 * 아래에 떠 있는 알약 모양 메뉴바(아이콘 + 아래 이름, 지금 화면은 회색 알약으로 표시).
 * 가로는 사이드바가 늘 보이고 아이콘 막대로 접을 수 있다(접힘 상태 기억).
 * 세로는 얇은 머리줄만 있고, 왼쪽 단추를 누르면 사이드바가 본문 위에 겹쳐 뜬다(메뉴를 고르거나 바깥을 누르면 닫힘).
 * 페이지 이름(타이틀)은 따로 띄우지 않는다 — 메뉴에서 지금 화면이 표시된다.
 */
export function AppShell({
  tabs,
  current,
  back,
  headerExtra,
}: {
  tabs: ShellTab[];
  current: string;
  /** 상세 화면이면 돌아갈 주소 — 폰 위쪽 왼쪽 둥근 단추 */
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
  const portrait = useMediaQuery(PORTRAIT_Q);
  // 가로: 접힘 여부를 기억 / 세로: 늘 접혀 있고 잠깐 펼친다
  const [landCollapsed, setLandCollapsed] = useState(() => localStorage.getItem(SIDE_KEY) === '1');
  const [portraitOpen, setPortraitOpen] = useState(false);
  useEffect(() => setPortraitOpen(false), [portrait, current]);
  const expanded = portrait ? portraitOpen : !landCollapsed;
  const toggleSide = () => {
    if (portrait) return setPortraitOpen((v) => !v);
    setLandCollapsed((v) => {
      localStorage.setItem(SIDE_KEY, v ? '0' : '1');
      return !v;
    });
  };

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
    <div
      className={s.root}
      data-side={sidebar ? (portrait ? 'slim' : landCollapsed ? 'rail' : 'full') : undefined}
    >
      {sidebar && portrait && (
        /* 태블릿 세로 — 얇은 머리줄만(왼쪽 사이드바 여는 단추 · 오른쪽 내 정보). 사이드바는 눌러야 겹쳐 뜬다 */
        <header className={s.slimHeader}>
          <button
            type="button"
            className={`${s.iconBtn} ${s.sideToggle}`}
            onClick={toggleSide}
            aria-label={t('plan.nav.expand')}
            aria-expanded={expanded}
          >
            <PanelLeftOpen size={22} />
          </button>
          <span className={s.spacer} />
          {headerExtra}
          {me}
        </header>
      )}
      {sidebar && (!portrait || expanded) ? (
        /* 태블릿 가로·PC — 늘 보이는 사이드바(접으면 아이콘 막대) / 세로 — 펼쳤을 때만 */
        <>
          {portrait && (
            <div className={s.sideBackdrop} onClick={() => setPortraitOpen(false)} aria-hidden />
          )}
          <aside className={s.sidebar} data-expanded={expanded}>
            <div className={s.sideTop}>
              {expanded && logo(s.sidebarBrand)}
              <button
                type="button"
                className={`${s.iconBtn} ${s.sideToggle}`}
                onClick={toggleSide}
                aria-label={t(expanded ? 'plan.nav.collapse' : 'plan.nav.expand')}
                aria-expanded={expanded}
              >
                {expanded ? <PanelLeftClose size={22} /> : <PanelLeftOpen size={22} />}
              </button>
            </div>
            <nav className={s.sideNav} aria-label={t('plan.nav.menu')}>
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={s.sideItem}
                  aria-current={current === tab.key ? 'page' : undefined}
                  aria-label={expanded ? undefined : tab.label}
                  title={expanded ? undefined : tab.label}
                  onClick={() => navigate(tab.path)}
                >
                  <tab.icon size={22} />
                  {expanded && <span>{tab.label}</span>}
                </button>
              ))}
            </nav>
            <div className={s.sideFoot}>
              {expanded && headerExtra}
              {me}
            </div>
          </aside>
        </>
      ) : null}

      {!sidebar && (
        /* 폰 — 위쪽 줄: 뒤로 · 메뉴 이름 · 설정 */
        <div className={s.phoneTop}>
          {back ? (
            <button
              type="button"
              className={s.roundBtn}
              onClick={() => navigate(back)}
              aria-label={t('plan.back')}
            >
              <ChevronLeft size={26} />
            </button>
          ) : (
            <span className={s.roundSlot} />
          )}
          <h1 className={s.phoneTitle}>{tabs.find((tab) => tab.key === current)?.label}</h1>
          <button
            type="button"
            className={s.roundBtn}
            onClick={() => setSettings(true)}
            aria-label={t('plan.nav.settings')}
          >
            <Settings size={24} />
          </button>
          {headerExtra && <div className={s.phoneExtra}>{headerExtra}</div>}
        </div>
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
            <tab.icon size={23} aria-hidden />
            <span className={s.tabbarLabel}>{tab.label}</span>
          </button>
        ))}
      </nav>

      {settings && <AppSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
