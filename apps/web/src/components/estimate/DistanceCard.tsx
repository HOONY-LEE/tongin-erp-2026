import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';
import { lazy, Suspense, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { Button } from '../ui';
import type { EstimateDetailData } from './types';
import styles from './estimate.module.css';

// 지도(leaflet)는 무겁다 — '지도' 버튼을 처음 누를 때 받는다
const RouteMapModal = lazy(() => import('./RouteMap').then((m) => ({ default: m.RouteMapModal })));

export const formatDuration = (min: number | null) =>
  min == null
    ? null
    : min >= 60
      ? i18n.t('est.dur.hm', { v0: Math.floor(min / 60), v1: min % 60 })
      : i18n.t('est.dur.m', { v0: min });

/** 이사 거리 — 출발지·도착지 주소로 잰 도로 거리·예상 소요. 지도 버튼은 두 주소를 경로로 이어 보여 준다. */
export function DistanceCard({ data }: { data: EstimateDetailData }) {
  const { t } = useTranslation();
  const [mapOpen, setMapOpen] = useState(false);
  // 한 번 연 뒤로는 계속 붙여 둔다(닫힘 애니메이션이 끊기지 않게)
  const [mapUsed, setMapUsed] = useState(false);
  if (mapOpen && !mapUsed) setMapUsed(true);

  const km = data.distanceKm == null ? null : Number(data.distanceKm);
  const hasAddr = !!data.fromAddr && !!data.toAddr;

  return (
    <div className={styles.distCard}>
      <div className={styles.distMain}>
        <span className={styles.infoLabel}>{t('est.distance')}</span>
        {km != null ? (
          <span className={styles.distValue}>
            <b>{km.toLocaleString()} km</b>
            {data.durationMin != null && (
              <span>
                {' '}
                {t('est.approx')} {formatDuration(data.durationMin)}
              </span>
            )}
            <span className={styles.distSrc}>
              {data.distanceSource === 'KAKAO' ? t('est.byRoad') : t('est.straight')}
            </span>
          </span>
        ) : (
          <span className={styles.distEmpty}>{hasAddr ? t('est.geoFail') : t('est.geoNeed')}</span>
        )}
      </div>
      <div className={styles.distActions}>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<MapIcon size={14} />}
          disabled={!hasAddr}
          onClick={() => setMapOpen(true)}
        >
          {t('est.map')}
        </Button>
      </div>

      {mapUsed && (
        <Suspense fallback={null}>
          <RouteMapModal estimateId={data.id} open={mapOpen} onClose={() => setMapOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
