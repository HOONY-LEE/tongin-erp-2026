import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  FileText,
  Megaphone,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { SkeletonText } from './ui';
import { isApprover, useApprovalCount } from './approver';
import { HomeMenu, type HomeCard } from './HomeMenu';
import { usePlanner } from './PlannerData';
import { dayLabel, fullAddr, stageOf, timeLabel, todayKey, type PlannerLead } from './plannerTypes';
import s from './planner.module.css';

/** 통인 자재몰(이사 자재 구매) */
const MALL_URL = 'https://tonginexpress.com/';

function AgendaRow({ lead, when }: { lead: PlannerLead; when: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" className={s.agendaRow} onClick={() => navigate(`/leads/${lead.id}`)}>
      <span className={s.agendaWhen}>{when}</span>
      <span className={s.agendaBody}>
        <div className={s.agendaName}>{lead.customerName}</div>
        <div className={s.agendaAddr}>{fullAddr(lead.fromAddr, lead.fromAddrDetail)}</div>
      </span>
      <ChevronRight size={20} className={s.muted} />
    </button>
  );
}

/** 홈 — 인사 + 큰 메뉴 카드(옛 앱과 같은 틀) + 오늘 방문·예약이 필요한 접수 */
export default function PlannerHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can, user } = useAuth();
  const approver = isApprover(user);
  const approvals = useApprovalCount(approver);
  const { leads, loading } = usePlanner();
  const today = todayKey();

  const { todays, upcoming, needVisit, todoCount } = useMemo(() => {
    const live = (leads ?? []).filter((l) => !['CANCELED', 'DONE', 'UNCLOSED'].includes(l.status));
    const byTime = (a: PlannerLead, b: PlannerLead) =>
      (a.visitDate ?? '').localeCompare(b.visitDate ?? '') ||
      (a.visitTime ?? '99').localeCompare(b.visitTime ?? '99');
    return {
      todays: live.filter((l) => l.visitDate === today).sort(byTime),
      upcoming: live
        .filter((l) => l.visitDate && l.visitDate > today)
        .sort(byTime)
        .slice(0, 5),
      needVisit: live.filter((l) => stageOf(l.status) === 'todo' && !l.visitDate),
      todoCount: live.filter((l) => stageOf(l.status) === 'todo').length,
    };
  }, [leads, today]);

  const card = (key: string) => ({
    key,
    title: t(`plan.cards.${key}`),
    desc: t(`plan.cards.${key}Desc`),
  });
  const cards: HomeCard[] = [
    ...(approver
      ? [
          {
            ...card('approvals'),
            to: '/approvals',
            icon: <ShieldCheck size={26} />,
            color: '#0f9488',
            badge: approvals,
          },
        ]
      : []),
    {
      ...card('leads'),
      to: '/leads',
      icon: <FileText size={26} />,
      color: '#ff7a3d',
      badge: todoCount,
    },
    ...(can('LEAD.CREATE')
      ? [{ ...card('intake'), to: '/leads/new', icon: <Truck size={26} />, color: '#2f9e5b' }]
      : []),
    { ...card('mall'), to: MALL_URL, icon: <Store size={26} />, color: '#e5484d' },
    { ...card('promo'), to: '/promo', icon: <Megaphone size={26} />, color: '#e79a1c' },
    { ...card('corp'), to: '/corp', icon: <Building2 size={26} />, color: '#3a6ff0' },
    { ...card('calendar'), to: '/calendar', icon: <CalendarDays size={26} />, color: '#7b61ff' },
  ];

  return (
    <>
      <HomeMenu cards={cards} />

      <div className={s.homeCols}>
        <section className={s.card}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>
              {t('plan.today')} <span className={s.count}>{todays.length}</span>
            </h2>
            <span className={s.muted}>{dayLabel(today)}</span>
          </div>
          {loading && !leads ? (
            <SkeletonText lines={3} quiet />
          ) : todays.length ? (
            <div className={s.agenda}>
              {todays.map((l) => (
                <AgendaRow
                  key={l.id}
                  lead={l}
                  when={timeLabel(l.visitTime) || t('plan.visitTimeNone')}
                />
              ))}
            </div>
          ) : (
            <div className={s.muted}>{t('plan.todayNone')}</div>
          )}
          {upcoming.length > 0 && (
            <>
              <div className={s.sectionHead} style={{ marginTop: 18 }}>
                <h2 className={s.sectionTitle}>{t('plan.upcoming')}</h2>
              </div>
              <div className={s.agenda}>
                {upcoming.map((l) => (
                  <AgendaRow
                    key={l.id}
                    lead={l}
                    when={[dayLabel(l.visitDate), timeLabel(l.visitTime)]
                      .filter(Boolean)
                      .join('\n')}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        <section className={s.card}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>
              {t('plan.needVisit')} <span className={s.count}>{needVisit.length}</span>
            </h2>
            <button type="button" className={s.linkBtn} onClick={() => navigate('/leads')}>
              {t('plan.seeAll')}
            </button>
          </div>
          {loading && !leads ? (
            <SkeletonText lines={3} quiet />
          ) : needVisit.length ? (
            <div className={s.agenda}>
              {needVisit.slice(0, 6).map((l) => (
                <AgendaRow key={l.id} lead={l} when={dayLabel(l.receivedDate)} />
              ))}
            </div>
          ) : (
            <div className={s.muted}>{t('plan.needVisitNone')}</div>
          )}
        </section>
      </div>
    </>
  );
}
