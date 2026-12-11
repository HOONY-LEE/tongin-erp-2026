import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, ChevronRight, Truck, Users } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { SkeletonText } from '@web/components/ui';
import type { FieldWorkOrder } from '@web/field/fieldTypes';
import { dayLabel, todayKey } from '../plannerTypes';
import { useCrew } from './CrewData';
import { WORK_COLOR, inTab, workStatusLabel } from './crewTypes';
import s from '../planner.module.css';

function WorkRow({ w, when }: { w: FieldWorkOrder; when: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" className={s.agendaRow} onClick={() => navigate(`/works/${w.id}`)}>
      <span className={s.agendaWhen}>{when}</span>
      <span className={s.agendaBody}>
        <div className={s.agendaName}>
          {w.customerName}{' '}
          <span className={s.badge} style={{ background: WORK_COLOR[w.status] ?? '#7c8ba1' }}>
            {workStatusLabel(w.status)}
          </span>
        </div>
        <div className={s.agendaAddr}>
          {w.fromAddr ?? '-'} → {w.toAddr ?? '-'}
        </div>
      </span>
      {w.crewCount > 0 && (
        <span className={s.muted} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <Users size={16} />
          {w.crewCount}
        </span>
      )}
      <ChevronRight size={20} className={s.muted} />
    </button>
  );
}

/** 작업팀 홈 — 인사 + 큰 메뉴 카드 + 오늘 작업 · 다가오는 작업 */
export default function CrewHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { works, loading } = useCrew();
  const today = todayKey();

  const { todays, upcoming, active } = useMemo(() => {
    const list = works ?? [];
    return {
      todays: list.filter((w) => inTab(w, 'today', today)),
      upcoming: list.filter((w) => inTab(w, 'upcoming', today)).slice(0, 6),
      active: list.filter((w) => inTab(w, 'active', today)),
    };
  }, [works, today]);

  const cards = [
    {
      key: 'works',
      to: '/works',
      icon: <Truck size={26} />,
      color: '#3a6ff0',
      badge: todays.length,
    },
    {
      key: 'calendar',
      to: '/calendar',
      icon: <CalendarDays size={26} />,
      color: '#7b61ff',
      badge: 0,
    },
  ] as const;
  const name = user?.employeeName ?? user?.loginId;

  return (
    <>
      <h1 className={s.hello}>
        {t('plan.hello')} <span className={s.helloName}>{name}</span> {t('plan.helloSuffix')}
      </h1>

      <div className={s.menuGrid}>
        {cards.map((c) => (
          <button key={c.key} type="button" className={s.menuCard} onClick={() => navigate(c.to)}>
            <span className={s.menuIcon} style={{ background: `${c.color}1f`, color: c.color }}>
              {c.icon}
            </span>
            <span className={s.menuText}>
              <div className={s.menuTitle}>
                {t(`plan.crew.cards.${c.key}`)}
                {c.badge > 0 && <span className={s.pill}>{c.badge}</span>}
              </div>
              <div className={s.menuDesc}>{t(`plan.crew.cards.${c.key}Desc`)}</div>
            </span>
            <ChevronRight size={22} className={s.muted} />
          </button>
        ))}
      </div>

      <div className={s.homeCols}>
        <section className={s.card}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>
              {t('plan.crew.today')} <span className={s.count}>{todays.length}</span>
            </h2>
            <span className={s.muted}>{dayLabel(today)}</span>
          </div>
          {loading && !works ? (
            <SkeletonText lines={3} />
          ) : todays.length ? (
            <div className={s.agenda}>
              {todays.map((w) => (
                <WorkRow key={w.id} w={w} when={t('plan.crew.todayShort')} />
              ))}
            </div>
          ) : (
            <div className={s.muted}>{t('plan.crew.todayNone')}</div>
          )}
          {active.filter((w) => w.scheduledDate !== today).length > 0 && (
            <>
              <div className={s.sectionHead} style={{ marginTop: 18 }}>
                <h2 className={s.sectionTitle}>{t('plan.crew.active')}</h2>
              </div>
              <div className={s.agenda}>
                {active
                  .filter((w) => w.scheduledDate !== today)
                  .map((w) => (
                    <WorkRow key={w.id} w={w} when={dayLabel(w.scheduledDate)} />
                  ))}
              </div>
            </>
          )}
        </section>

        <section className={s.card}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>
              {t('plan.crew.upcoming')} <span className={s.count}>{upcoming.length}</span>
            </h2>
            <button
              type="button"
              className={s.linkBtn}
              onClick={() => navigate('/works?tab=upcoming')}
            >
              {t('plan.seeAll')}
            </button>
          </div>
          {loading && !works ? (
            <SkeletonText lines={3} />
          ) : upcoming.length ? (
            <div className={s.agenda}>
              {upcoming.map((w) => (
                <WorkRow key={w.id} w={w} when={dayLabel(w.scheduledDate)} />
              ))}
            </div>
          ) : (
            <div className={s.muted}>{t('plan.crew.upcomingNone')}</div>
          )}
        </section>
      </div>
    </>
  );
}
