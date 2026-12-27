import { useTranslation } from 'react-i18next';
import { Skeleton } from '@web/components/ui';
import s from '../planner.module.css';

/** 목록 불러오는 자리 — 접수·작업 카드와 같은 모양 */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <div className={s.skelList} role="status" aria-label={t('ui.loadingShort')}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.leadCard}>
          <div className={s.leadCardTop}>
            <span className={s.leadCardName}>
              <Skeleton width={i % 2 ? 90 : 130} height={18} />
            </span>
            <Skeleton width={48} height={24} radius={6} />
          </div>
          <Skeleton width={120} height={14} />
          <div className={s.leadCardDates}>
            {[0, 1, 2].map((k) => (
              <Skeleton key={k} width="80%" height={30} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
