import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, PageSkeleton, SegmentedControl } from '../components/ui';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import { useAuth } from '../auth/AuthContext';
import { PageHubContext } from '../lib/pageHub';

const Partners = lazy(() => import('./Partners'));
const PriceConditions = lazy(() => import('./PriceConditions'));
const Alliances = lazy(() => import('./Alliances'));
const Crm = lazy(() => import('./Crm'));

type Tab = 'partner' | 'alliance' | 'price' | 'b2b';

const TABS = [
  { key: 'partner', label: 'misc.partners', perm: 'PARTNER.READ' },
  { key: 'alliance', label: 'ally.title', perm: 'PARTNER.READ' },
  { key: 'price', label: 'misc.priceConditions', perm: 'PRICE_CONDITION.READ' },
  { key: 'b2b', label: 'pmgmt.b2b', perm: 'B2B_CRM.READ' },
] as const satisfies readonly { key: Tab; label: string; perm: string }[];

/**
 * 거래처 관리 — 거래처 목록·제휴·전속·가격 조건·기업 영업(거래 전 회사)을 한 메뉴에 탭으로.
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
  // 제휴·전속·기업 영업은 자기 머리글에 묶음 제목·탭을 단다
  if (tab === 'alliance' || tab === 'b2b')
    return (
      <PageHubContext.Provider value={hub}>
        <Suspense fallback={<PageSkeleton />}>
          {tab === 'alliance' ? <Alliances /> : <Crm key="B2B" pipeline="B2B" />}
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
