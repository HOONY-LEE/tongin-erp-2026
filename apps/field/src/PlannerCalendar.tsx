import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { formatPhone } from '@web/lib/phone';
import { FieldCalendar, type CalEvent, type CalKind } from './ui/FieldCalendar';
import { usePlanner } from './PlannerData';
import { STATUS_COLOR, statusKey, statusLabel, timeLabel } from './plannerTypes';

/** "2026-12-03" → "12/3" */
const md = (v: string | null) => {
  if (!v) return '-';
  const [, m, d] = v.split('-').map(Number);
  return `${m}/${d}`;
};

/**
 * 캘린더 — 내 접수를 상담일(방문 예약)·작업일(이사일)·접수일로 날짜에 올려 본다.
 * 옛 플래너 앱과 같은 색: 상담 주황, 작업 파랑, 접수 회색(처음엔 꺼 둠).
 */
export default function PlannerCalendar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { leads, loading } = usePlanner();

  const kinds: CalKind[] = useMemo(
    () => [
      {
        key: 'visit',
        label: t('plan.cal.kind.visit'),
        color: '#FF7F3B',
        ink: '#B4501A',
        inkDark: '#FFB48A',
      },
      {
        key: 'move',
        label: t('plan.cal.kind.move'),
        color: '#3A6FF0',
        ink: '#2148B5',
        inkDark: '#9DB8FF',
      },
      {
        key: 'received',
        label: t('plan.cal.kind.received'),
        color: '#7C8BA1',
        ink: '#4A5566',
        inkDark: '#C3CBD8',
      },
    ],
    [t],
  );

  const events = useMemo(() => {
    const out: CalEvent[] = [];
    for (const l of leads ?? []) {
      const base = {
        id: l.id,
        name: l.customerName,
        sub: [
          l.customerPhone ? formatPhone(l.customerPhone) : '-',
          `${t('plan.short.received')} ${md(l.receivedDate)}`,
          `${t('plan.cal.kind.visit')} ${md(l.visitDate)}${l.visitTime ? ` ${timeLabel(l.visitTime)}` : ''}`,
          `${t('plan.cal.kind.move')} ${md(l.moveDate)}`,
        ].join(' · '),
        statusLabel: statusLabel(l),
        statusColor: STATUS_COLOR[statusKey(l)],
        canceled: l.status === 'CANCELED',
        searchText: l.customerPhone ?? '',
        onOpen: () => navigate(`/leads/${l.id}`),
      };
      if (l.visitDate) out.push({ ...base, kind: 'visit', date: l.visitDate });
      if (l.moveDate) out.push({ ...base, kind: 'move', date: l.moveDate });
      out.push({ ...base, kind: 'received', date: l.receivedDate });
    }
    return out;
  }, [leads, navigate, t]);

  return (
    <FieldCalendar
      kinds={kinds}
      defaultKinds={['visit', 'move']}
      dayOrder={['move', 'visit', 'received']}
      events={events}
      loading={loading && !leads}
      prefKey="tongin_field_cal_planner"
      searchPlaceholder={t('plan.cal.searchPh')}
    />
  );
}
