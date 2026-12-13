import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { formatPhone } from '@web/lib/phone';
import { FieldCalendar, type CalEvent, type CalKind } from '../ui/FieldCalendar';
import { useCrew } from './CrewData';
import { WORK_COLOR, workStatusLabel } from './crewTypes';

/** 캘린더 — 내 작업을 작업일에 올려 본다(플래너 캘린더와 같은 모양) */
export default function CrewCalendar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { works, loading } = useCrew();

  const kinds: CalKind[] = useMemo(
    () => [
      {
        key: 'work',
        label: t('plan.cal.kind.move'),
        color: '#3A6FF0',
        ink: '#2148B5',
        inkDark: '#9DB8FF',
      },
    ],
    [t],
  );
  const events = useMemo(
    () =>
      (works ?? [])
        .filter((w) => w.scheduledDate)
        .map(
          (w): CalEvent => ({
            id: w.id,
            kind: 'work',
            date: w.scheduledDate as string,
            name: w.customerName,
            sub: [
              w.customerPhone ? formatPhone(w.customerPhone) : null,
              `${w.fromAddr ?? '-'} → ${w.toAddr ?? '-'}`,
            ]
              .filter(Boolean)
              .join(' · '),
            statusLabel: workStatusLabel(w.status),
            statusColor: WORK_COLOR[w.status],
            searchText: `${w.customerPhone ?? ''} ${w.workNo}`,
            onOpen: () => navigate(`/works/${w.id}`),
          }),
        ),
    [works, navigate],
  );

  return (
    <FieldCalendar
      kinds={kinds}
      defaultKinds={['work']}
      events={events}
      loading={loading && !works}
      prefKey="tongin_field_cal_crew"
      searchPlaceholder={t('plan.cal.searchPh')}
    />
  );
}
