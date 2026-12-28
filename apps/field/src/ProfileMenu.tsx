import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ExternalLink, KeyRound, LogOut, Settings } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import s from './planner.module.css';

/**
 * 내 프로필 단추 — 누르면 설정·CS works 열기·로그아웃 메뉴가 펼쳐진다.
 * 폰(위 오른쪽)은 둥근 단추만, 태블릿·PC는 이름까지. 자리가 없으면 위로 펼친다(사이드바 아래쪽).
 */
export function ProfileMenu({
  round,
  onSettings,
  onLoginCode,
  beforeLogout,
}: {
  round?: boolean;
  onSettings: () => void;
  /** 웹·데스크톱 로그인 번호 띄우기 */
  onLoginCode: () => void;
  /** 로그아웃하기 전에 적던 내용을 저장한다 — false면 머문다 */
  beforeLogout: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { user, logout, can } = useAuth();
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const name = user?.employeeName ?? user?.loginId ?? '';
  // CS works는 다른 주소의 별도 앱 — 주소(VITE_WORKS_URL)가 정해져 있을 때만 보인다
  const worksUrl = import.meta.env.VITE_WORKS_URL as string | undefined;
  const canErp = !!worksUrl && (can('STATS.READ') || can('LEAD.READ'));

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      const m = menu.current;
      if (!r || !m) return;
      const below = r.bottom + 8 + m.offsetHeight <= window.innerHeight - 8;
      // 화면 오른쪽 절반의 단추는 오른쪽 끝을 맞춘다
      const left = r.left > window.innerWidth / 2 ? r.right - m.offsetWidth : r.left;
      setPos({
        top: below ? r.bottom + 8 : Math.max(8, r.top - 8 - m.offsetHeight),
        left: Math.min(Math.max(8, left), window.innerWidth - m.offsetWidth - 8),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const down = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !btn.current?.contains(n)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const run = (f: () => void) => () => {
    setOpen(false);
    f();
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={round ? s.meRound : s.me}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('plan.nav.profile', { name })}
      >
        <span className={s.avatar}>{name.slice(0, 1)}</span>
        {!round && (
          <span className={s.meName}>
            {name} {t('plan.helloSuffix')}
          </span>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className={s.profileMenu}
            role="menu"
            aria-label={t('plan.nav.profile', { name })}
            style={pos ?? { visibility: 'hidden' }}
          >
            <div className={s.profileHead}>
              <span className={s.avatar}>{name.slice(0, 1)}</span>
              <span>
                <b>{name}</b>
                <small>{[user?.positionName, user?.loginId].filter(Boolean).join(' · ')}</small>
              </span>
            </div>
            <button type="button" role="menuitem" onClick={run(onSettings)}>
              <Settings size={20} aria-hidden />
              {t('plan.nav.settings')}
            </button>
            {user?.loginCode && (
              <button type="button" role="menuitem" onClick={run(onLoginCode)}>
                <KeyRound size={20} aria-hidden />
                {t('plan.code.menu')}
              </button>
            )}
            {canErp && (
              <button
                type="button"
                role="menuitem"
                onClick={run(() => window.open(worksUrl, '_blank', 'noopener'))}
              >
                <ExternalLink size={20} aria-hidden />
                {t('plan.set.toErp')}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              data-danger=""
              onClick={run(() => void beforeLogout().then((ok) => ok && logout()))}
            >
              <LogOut size={20} aria-hidden />
              {t('plan.set.logout')}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
