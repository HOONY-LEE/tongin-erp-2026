import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../../../lib/api';
import { EstimateSkeleton } from '../EstimateSkeleton';
import { StepTabs, type StepDef } from '../parts';
import { useAutoSave } from '../autoSave';
import styles from '../estimate.module.css';
import { CorpBasicTab } from './CorpBasicTab';
import { CorpItemsTab } from './CorpItemsTab';
import { CorpCostTab } from './CorpCostTab';
import type { CorpCatalog, CorpData } from './types';

type Key = 'basic' | 'items' | 'cost';
const KEYS: Key[] = ['basic', 'items', 'cost'];

// 사전은 견적마다 같아서 한 번만 받는다
let catalogJob: Promise<CorpCatalog> | null = null;
const loadCatalog = () => {
  catalogJob ??= api<CorpCatalog>('/estimates/corp/catalog').catch((e: unknown) => {
    catalogJob = null;
    throw e;
  });
  return catalogJob;
};

/**
 * 기업이전 견적 — 옛 전자계약시스템 '기업이전 견적서'와 같은 3단계(기본정보·물품정보·산출내역서).
 * CS works 견적 상세와 통인 FIELD 접수 상세가 상품의 견적 틀이 B2B일 때 4단계 대신 이걸 그린다.
 */
export function CorpEstimate({
  estimateId,
  canEdit,
  priceLocked,
  onSaved,
  extra,
  basicTop,
  panelClassName,
}: {
  estimateId: string;
  canEdit: boolean;
  /** 고객 서명 뒤 — 금액만 잠근다(기본정보·물품정보·산출내역서의 글자 칸은 고칠 수 있다) */
  priceLocked?: boolean;
  /** 저장 뒤 — 견적 본문(금액·주소·날짜)이 바뀌었으니 화면 쪽도 다시 읽게 */
  onSaved?: () => void;
  /** 탭 아래에 붙일 것(견적서 보기·보내기 등) — 탭 키별 */
  extra?: Partial<Record<Key, ReactNode>>;
  /** 기본정보 탭 맨 위에 붙일 것(방문 예약) */
  basicTop?: ReactNode;
  panelClassName?: string;
}) {
  const { t } = useTranslation();
  const auto = useAutoSave();
  const [data, setData] = useState<CorpData | null>(null);
  const [catalog, setCatalog] = useState<CorpCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [params, setParams] = useSearchParams();
  // 탭을 바꿔도 들어올 때 받은 상태(어느 목록에서 왔는지)는 그대로 둔다
  const { state: navState } = useLocation();
  const tab: Key = KEYS.find((k) => k === params.get('tab')) ?? 'basic';
  const setTab = (k: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('tab', k);
        return n;
      },
      { replace: true, state: navState },
    );

  useEffect(() => {
    let alive = true;
    setData(null);
    Promise.all([api<CorpData>(`/estimates/${estimateId}/corp`), loadCatalog()])
      .then(([d, cat]) => {
        if (!alive) return;
        setData(d);
        setCatalog(cat);
        setError(null);
      })
      .catch(
        (e: unknown) => alive && setError(e instanceof ApiError ? e.message : t('corp.loadFailed')),
      );
    return () => {
      alive = false;
    };
  }, [estimateId, t]);

  const [handlers] = useState(
    () =>
      Object.fromEntries(
        KEYS.map((k) => [k, (v: boolean) => setDirty((d) => (d[k] === v ? d : { ...d, [k]: v }))]),
      ) as Record<Key, (v: boolean) => void>,
  );
  const anyDirty = Object.values(dirty).some(Boolean);
  useEffect(() => {
    if (!anyDirty) return;
    const stop = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [anyDirty]);

  const saved = useCallback(
    (next: CorpData) => {
      setData(next);
      onSaved?.();
    },
    [onSaved],
  );

  if (error) return <div className={styles.sub}>{error}</div>;
  if (!data || !catalog) return <EstimateSkeleton steps={KEYS.length} />;

  const steps: StepDef[] = KEYS.map((k) => ({
    key: k,
    label: t(`corp.tab.${k}`),
    short: t(`corp.tabShort.${k}`),
  }));
  const props = { estimateId, data, catalog, canEdit, priceLocked, onSaved: saved };
  return (
    <>
      <StepTabs
        steps={steps}
        value={tab}
        onChange={(k) => (auto ? auto.move(k, setTab) : setTab(k))}
        dirty={dirty}
      />
      <div className={panelClassName} hidden={tab !== 'basic'}>
        {basicTop}
        <CorpBasicTab {...props} onDirtyChange={handlers.basic} />
        {extra?.basic}
      </div>
      <div className={panelClassName} hidden={tab !== 'items'}>
        <CorpItemsTab {...props} onDirtyChange={handlers.items} />
        {extra?.items}
      </div>
      <div className={panelClassName} hidden={tab !== 'cost'}>
        <CorpCostTab {...props} onDirtyChange={handlers.cost} />
        {extra?.cost}
      </div>
    </>
  );
}
