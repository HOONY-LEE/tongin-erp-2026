import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import s from './planner.module.css';

export interface HomeCard {
  key: string;
  title: string;
  desc: string;
  /** 앱 안 주소, https로 시작하면 새 창 */
  to: string;
  icon: ReactNode;
  color: string;
  badge?: number;
}

/** 홈 위쪽 — 인사 + 큰 메뉴 카드. 플래너·작업팀이 같이 쓴다 */
export function HomeMenu({ cards }: { cards: HomeCard[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  return (
    <>
      <h2 className={s.hello}>
        {t('plan.hello')} <em>{user?.employeeName ?? user?.loginId}</em> {t('plan.helloSuffix')}
      </h2>
      <nav className={s.menuGrid} aria-label={t('plan.nav.menu')}>
        {cards.map((c) => {
          const out = c.to.startsWith('https://');
          const body = (
            <>
              <span className={s.menuIcon} style={{ background: `${c.color}1a`, color: c.color }}>
                {c.icon}
              </span>
              <span className={s.menuText}>
                <span className={s.menuTitle}>
                  {c.title}
                  {!!c.badge && <span className={s.pill}>{c.badge}</span>}
                </span>
                <span className={s.menuDesc}>{c.desc}</span>
              </span>
              {out ? (
                <ExternalLink size={20} className={s.muted} aria-hidden />
              ) : (
                <ChevronRight size={22} className={s.muted} aria-hidden />
              )}
            </>
          );
          return out ? (
            <a key={c.key} className={s.menuCard} href={c.to} target="_blank" rel="noopener">
              {body}
            </a>
          ) : (
            <button key={c.key} type="button" className={s.menuCard} onClick={() => navigate(c.to)}>
              {body}
            </button>
          );
        })}
      </nav>
    </>
  );
}
