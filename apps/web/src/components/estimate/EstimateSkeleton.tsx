import { useTranslation } from 'react-i18next';
import { Skeleton } from '../ui';
import styles from './estimate.module.css';

/** 견적 화면 불러오는 자리 — 단계 탭과 입력칸이 뜰 자리 그대로라 다 뜬 뒤에 화면이 튀지 않는다 */
export function EstimateSkeleton({ steps = 4 }: { steps?: number }) {
  const { t } = useTranslation();
  return (
    <div className={styles.skel} role="status" aria-label={t('ui.loadingShort')}>
      <div className={styles.skelSteps}>
        {Array.from({ length: steps }, (_, i) => (
          <Skeleton key={i} height={44} radius={10} />
        ))}
      </div>
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className={styles.skelField}>
          <Skeleton width={i % 2 ? 56 : 80} height={13} />
          <Skeleton height={46} radius={10} />
        </div>
      ))}
    </div>
  );
}
