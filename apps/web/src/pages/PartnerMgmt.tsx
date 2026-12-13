import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, PageSkeleton, SegmentedControl } from '../components/ui';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import { useAuth } from '../auth/AuthContext';
import { PageHubContext } from '../lib/pageHub';

const Partners = lazy(() => import('./Partners'));
const PriceConditions = lazy(() => import('./PriceConditions'));
const Crm = lazy(() => import('./Crm'));

type Tab = 'partner' | 'price' | 'b2b';

const TABS = [
  { key: 'partner', label: 'misc.partners', perm: 'PARTNER.READ' },
  { key: 'price', label: 'misc.priceConditions', perm: 'PRICE_CONDITION.READ' },
  { key: 'b2b', label: 'pmgmt.b2b', perm: 'B2B_CRM.READ' },
] as const satisfies readonly { key: Tab; label: string; perm: string }[];

/**
 * 거래처 관리 — 거래처 목록·가격 조건·기업 영업(기업 이사 고객관리)을 한 메뉴에 탭으로.
 * 제휴·전속(따로 계약을 맺은 곳)은 별도 메뉴.
 * 권한이 있는 탭만 보인다. 탭은 주소의 ?tab= 에 남는다.
 */
export default function PartnerMgmt() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [refreshKey, setRefreshKey] = useState(0);
  const { updatedAt, touch } = useUpdatedAt();
  const allowed = TABS.filter((x) => can(x.perm));
  const asked = params.get('tab') as Tab | null;
  const tab: Tab | undefined = allowed.find((x) => x.key === asked)?.key ?? allowed[0]?.key;
  const inDetail = params.has('detail');

  const allowedKey = allowed.map((x) => x.key).join();
  const hub = useMemo(
    () => ({
      title: t('misc.partnerMgmt'),
      tabs:
        allowed.length > 1 ? (
          <SegmentedControl
            value={tab}
            // 탭을 바꾸면 앞 화면의 필터·상세 주소는 버린다
            onChange={(v) => setParams(new URLSearchParams({ tab: v }), { replace: true })}
            options={allowed.map((x) => ({ value: x.key, label: t(x.label) }))}
          />
        ) : null,
    }),
    [t, tab, allowedKey],
  );

  if (!tab) return null;
  // 기업 영업은 자기 머리글에 묶음 제목·탭을 단다
  if (tab === 'b2b')
    return (
      <PageHubContext.Provider value={hub}>
        <Suspense fallback={<PageSkeleton />}>
          <Crm key="B2B" pipeline="B2B" />
        </Suspense>
      </PageHubContext.Provider>
    );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!inDetail && (
        <PageHeader
          title={hub.title}
          onRefresh={() => {
            setRefreshKey((k) => k + 1);
            touch();
          }}
          updatedAt={updatedAt}
          footer={hub.tabs}
        />
      )}
      <Suspense fallback={<PageSkeleton />}>
        {tab === 'partner' ? (
          <Partners key={`partner-${refreshKey}`} />
        ) : (
          <PriceConditions key={`price-${refreshKey}`} />
        )}
      </Suspense>
    </div>
  );
}
