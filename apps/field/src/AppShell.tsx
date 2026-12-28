import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
  useOutletContext,
} from 'react-router-dom';
import { ChevronLeft, PanelLeftClose, PanelLeftOpen, type LucideIcon } from 'lucide-react';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import { AppSettings } from './AppSettings';
import { LoginCodeSheet, usePendingLogin } from './LoginCodeSheet';
import { ProfileMenu } from './ProfileMenu';
import { PageLoader } from './ui';
import { PORTRAIT_Q, SIDEBAR_Q, useMediaQuery } from './ui/useMediaQuery';
import { PushAsk } from './PushAsk';
import s from './planner.module.css';

const SIDE_KEY = 'field.sideCollapsed';

interface Shell {
  setTitle: (title: PhoneTitle | null) => void;
  /** 화면을 떠나기 전에 물어볼 것 — false면 머문다(상세 화면이 자동 저장을 건다) */
  guard: MutableRefObject<(() => Promise<boolean>) | null>;
  /** 지금 화면을 저장하고 옮긴다 */
  go: (path: string) => void;
}
export const useShell = () => useOutletContext<Shell>();

/** 폰 위쪽 줄 제목을 메뉴 이름 대신 바꾼다(상세 화면). 화면을 나가면 메뉴 이름으로 돌아간다 */
/** 폰 위쪽 줄 제목 — 길면 text만 …으로 줄고 tail(접수번호)은 늘 다 보인다 */
interface PhoneTitle {
  text: string;
  tail?: string;
}
export function usePhoneTitle(text: string, tail?: string) {
  const { setTitle } = useShell();
  useLayoutEffect(() => {
    setTitle({ text, tail });
    return () => setTitle(null);
  }, [text, tail, setTitle]);
}

export interface ShellTab {
  key: string;
  path: string;
  icon: LucideIcon;
  /** 폰 메뉴바에서 고른 메뉴일 때 — 채운 모양(navIcons) */
  filled: (p: { size?: number }) => JSX.Element;
  label: string;
}

/**
 * 통인현장앱 화면 틀 — 플래너·현장 작업팀이 같이 쓴다.
 * 태블릿(가로·세로)은 왼쪽 사이드바.
 * 폰은 위쪽 줄(왼쪽 뒤로·메뉴 이름 · 오른쪽 내 프로필(설정·로그아웃 메뉴), 스크롤해도 고정)과
 * 아래에 떠 있는 유리 느낌 메뉴바(아이콘 + 아래 이름, 지금 화면은 채운 아이콘과 알약으로 표시).
 * 가로는 사이드바가 늘 보이고 아이콘 막대로 접을 수 있다(접힘 상태 기억).
 * 세로는 얇은 머리줄만 있고, 왼쪽 단추를 누르면 사이드바가 본문 위에 겹쳐 뜬다(메뉴를 고르거나 바깥을 누르면 닫힘).
 * 페이지 이름(타이틀)은 따로 띄우지 않는다 — 메뉴에서 지금 화면이 표시된다.
 */
export function AppShell({
  tabs,
  current,
  back,
  hideTabbar = false,
  headerExtra,
}: {
  tabs: ShellTab[];
  current: string;
  /** 상세 화면이면 돌아갈 주소 — 폰 위쪽 왼쪽 둥근 단추 */
  back?: string;
  /** 폰 아래 메뉴바를 숨긴다(상세·접수처럼 적는 화면) — 나갈 때는 위쪽 뒤로 */
  hideTabbar?: boolean;
  /** 머리줄 오른쪽, 내 이름 앞(출퇴근 단추 등) */
  headerExtra?: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // 다른 화면으로 옮기면 맨 위부터(뒤로 가기는 브라우저가 기억한 자리 그대로)
  const { pathname } = useLocation();
  const moved = useNavigationType();
  useEffect(() => {
    if (moved !== 'POP') window.scrollTo(0, 0);
  }, [pathname, moved]);
  const [settings, setSettings] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [pendingLogin, clearPending] = usePendingLogin();
  // 승인 요청 알림을 누르면 그 화면으로
  useEffect(() => {
    const onPush = (e: MessageEvent<{ type?: string; clicked?: boolean }>) => {
      if (e.data?.type === 'approval' && e.data.clicked) navigate('/approvals');
    };
    navigator.serviceWorker?.addEventListener('message', onPush);
    return () => navigator.serviceWorker?.removeEventListener('message', onPush);
  }, [navigate]);
  /** 상세 화면이 메뉴 이름 대신 띄우는 제목(접수번호) */
  const [title, setTitle] = useState<PhoneTitle | null>(null);
  const guard = useRef<(() => Promise<boolean>) | null>(null);
  const mayLeave = useCallback(async () => !guard.current || (await guard.current()), []);
  const go = useCallback(
    (path: string) => void mayLeave().then((ok) => ok && navigate(path)),
    [mayLeave, navigate],
  );
  const shell = useMemo<Shell>(() => ({ setTitle, guard, go }), [go]);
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
      onClick={() => go('/')}
      aria-label={t('plan.appName')}
    >
      <img className={s.brandLogo} src="/brand/tongin-logo-color.png" alt="" />
    </button>
  );
  const currentAt = tabs.findIndex((tab) => tab.key === current);
  const menu = {
    onSettings: () => setSettings(true),
    onLoginCode: () => setCodeOpen(true),
    beforeLogout: mayLeave,
  };
  const me = <ProfileMenu {...menu} />;

  return (
    <div
      className={s.root}
      data-tabbar={hideTabbar ? 'off' : undefined}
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
                  onClick={() => go(tab.path)}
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
        /* 폰 — 위쪽 줄: 뒤로 · 메뉴 이름 · 내 프로필 */
        <header className={s.phoneTop}>
          {back && (
            <button
              type="button"
              className={`${s.iconBtn} ${s.phoneBack}`}
              onClick={() => go(back)}
              aria-label={t('plan.back')}
            >
              <ChevronLeft size={28} />
            </button>
          )}
          <h1 className={s.phoneTitle}>
            <span>{title ? title.text : tabs.find((tab) => tab.key === current)?.label}</span>
            {title?.tail && <small>({title.tail})</small>}
          </h1>
          <ProfileMenu round {...menu} />
        </header>
      )}
      {!sidebar && headerExtra && <div className={s.phoneExtra}>{headerExtra}</div>}

      <main className={s.main}>
        <PageLoader className={s.pageLoader} />
        {!online && <div className={s.offline}>{t('plan.offline')}</div>}
        <PushAsk />
        <ErrorBoundary>
          <Outlet context={shell} />
        </ErrorBoundary>
      </main>

      {(codeOpen || pendingLogin) && (
        <LoginCodeSheet
          key={pendingLogin?.id ?? 'menu'}
          from={pendingLogin}
          onClose={() => {
            setCodeOpen(false);
            clearPending();
          }}
        />
      )}

      {!hideTabbar && (
        <nav
          className={s.tabbar}
          aria-label={t('plan.nav.menu')}
          style={{ '--n': tabs.length, '--i': currentAt } as CSSProperties}
        >
          {/* 지금 메뉴 표시 — 메뉴를 옮기면 미끄러진다 */}
          {currentAt >= 0 && <span className={s.tabbarPill} aria-hidden />}
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={s.tabbarItem}
              aria-current={current === tab.key ? 'page' : undefined}
              onClick={() => go(tab.path)}
            >
              {current === tab.key ? <tab.filled size={25} /> : <tab.icon size={25} aria-hidden />}
              <span className={s.tabbarLabel}>{tab.label}</span>
            </button>
          ))}
        </nav>
      )}

      {settings && <AppSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
