import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import styles from './skeleton.module.css';

// 지금 화면에 떠 있는 스켈레톤 수 — 하나라도 있으면 PageLoader가 '불러오는 중'을 띄운다
let showing = 0;
const listeners = new Set<() => void>();
const count = (n: number) => {
  showing += n;
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** 스켈레톤이 없는 화면(캘린더·지도·그래프 등)에서 불러오는 동안 '불러오는 중' 표시를 띄운다 */
export function usePageLoading(loading: boolean) {
  useLayoutEffect(() => {
    if (!loading) return;
    count(1);
    return () => count(-1);
  }, [loading]);
}

/** 금방 끝나는 로딩에는 띄우지 않는다(깜빡임 방지) */
const LOADER_DELAY_MS = 250;

/**
 * 본문 가운데 뜨는 '불러오는 중' 표시 — 화면마다 넣지 않고 틀(AppLayout)에 한 번만 둔다.
 * 스켈레톤이 떠 있는 동안 보인다. 화면 읽기 프로그램에는 스켈레톤 쪽이 이미 알리므로 숨긴다.
 */
export function PageLoader({ className }: { className?: string }) {
  const { t } = useTranslation();
  const loading = useSyncExternalStore(subscribe, () => showing > 0);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!loading) return setShow(false);
    const id = setTimeout(() => setShow(true), LOADER_DELAY_MS);
    return () => clearTimeout(id);
  }, [loading]);
  if (!show) return null;
  return (
    <div className={[styles.loader, className].filter(Boolean).join(' ')} aria-hidden>
      <span className={styles.loaderPill}>
        <Loader2 size={22} className="ark-spin" />
        {t('ui.loadingShort')}
      </span>
    </div>
  );
}

/**
 * 스켈레톤 — 데이터가 오기 전 글자·숫자 자리를 연한 상자로 채워 '곧 뜬다'를 보여 준다(토스 앱처럼).
 * 화면 읽기 프로그램에는 '불러오는 중'으로 한 번만 알린다(상자 하나하나는 숨김).
 */
export function Skeleton({
  width = '100%',
  height = 14,
  radius = 6,
  style,
  quiet = false,
}: {
  width?: number | string;
  height?: number | string;
  radius?: number;
  style?: CSSProperties;
  /** 화면 일부만 기다리는 자리 — 가운데 '불러오는 중' 표시는 띄우지 않는다 */
  quiet?: boolean;
}) {
  usePageLoading(!quiet);
  return (
    <span
      className={styles.box}
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden
    />
  );
}

/** 여러 줄 글 — 마지막 줄은 짧게 */
export function SkeletonText({
  lines = 3,
  gap = 8,
  quiet,
}: {
  lines?: number;
  gap?: number;
  quiet?: boolean;
}) {
  return (
    <span className={styles.stack} style={{ gap }} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} quiet={quiet} width={i === lines - 1 && lines > 1 ? '60%' : '100%'} />
      ))}
    </span>
  );
}

/** 표 자리 — 툴바·머리줄·행 */
export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  // 열마다 폭을 조금씩 달리해 진짜 표처럼 보이게
  const widths = ['70%', '55%', '80%', '45%', '65%', '50%', '75%'];
  const { t } = useTranslation();
  return (
    <div className={styles.table} role="status" aria-label={t('ui.loadingShort')}>
      <div className={styles.toolbar}>
        <Skeleton width={220} height={32} radius={8} />
        <Skeleton width={90} height={32} radius={8} />
      </div>
      <div className={styles.thead}>
        {Array.from({ length: cols }, (_, c) => (
          <Skeleton key={c} width="40%" height={12} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={styles.tr}>
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} width={widths[(r + c) % widths.length]} height={14} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** 상세 화면 자리 — 제목·태그·카드 몇 개 */
export function PageSkeleton({ cards = 2 }: { cards?: number }) {
  const { t } = useTranslation();
  return (
    <div className={styles.page} role="status" aria-label={t('ui.loadingShort')}>
      <div className={styles.header}>
        <Skeleton width={260} height={28} radius={8} />
        <span className={styles.row}>
          <Skeleton width={70} height={22} radius={999} />
          <Skeleton width={120} height={22} radius={999} />
        </span>
      </div>
      <Skeleton height={44} radius={12} />
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className={styles.card}>
          <Skeleton width={140} height={18} />
          <div className={styles.grid}>
            {Array.from({ length: 6 }, (_, k) => (
              <span key={k} className={styles.stack}>
                <Skeleton width={70} height={11} />
                <Skeleton width={k % 2 ? '70%' : '90%'} height={16} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
