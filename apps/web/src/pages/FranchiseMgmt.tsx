import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { PageSkeleton, SegmentedControl } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { PageHubContext } from '../lib/pageHub';

const Branches = lazy(() => import('./Branches'));
const Franchise = lazy(() => import('./Franchise'));
const BranchCases = lazy(() => import('./BranchCases'));
const MaterialOrders = lazy(() => import('./MaterialOrders'));
const Crm = lazy(() => import('./Crm'));
const BranchStatements = lazy(() => import('./BranchStatements'));

type FranchiseSection = 'list' | 'contract' | 'cases' | 'orders' | 'recruit' | 'settlement';

const SECTIONS = [
  { key: 'list', label: 'fmgmt.list', perm: 'ORG_UNIT.READ' },
  { key: 'contract', label: 'fmgmt.contract', perm: 'FRANCHISE.READ' },
  { key: 'cases', label: 'fmgmt.cases', perm: 'BRANCH_CASE.READ' },
  { key: 'orders', label: 'fmgmt.orders', perm: 'MATERIAL_ORDER.READ' },
  { key: 'recruit', label: 'fmgmt.recruit', perm: 'FRANCHISE.READ' },
  { key: 'settlement', label: 'fmgmt.settlement', perm: 'SETTLEMENT.READ' },
] as const satisfies readonly { key: FranchiseSection; label: string; perm: string }[];

/**
 * 가맹점 관리 — 가맹점(=지점) 목록·계약 현황·관리 기록·발주·가맹 상담(모집)·정산을 한 메뉴에 탭으로.
 * 권한이 있는 탭만 보인다. 탭은 주소의 ?section= 에 남는다.
 */
export default function FranchiseMgmt() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const allowed = SECTIONS.filter((s) => can(s.perm));
  const asked = params.get('section') as FranchiseSection | null;
  const section: FranchiseSection | undefined =
    allowed.find((s) => s.key === asked)?.key ?? allowed[0]?.key;

  const allowedKey = allowed.map((s) => s.key).join();
  const hub = useMemo(
    () => ({
      title: t('nav.branches'),
      tabs:
        allowed.length > 1 ? (
          <SegmentedControl
            value={section}
            // 탭을 바꾸면 앞 화면의 필터·상세 주소는 버린다
            onChange={(v) => setParams(new URLSearchParams({ section: v }), { replace: true })}
            options={allowed.map((s) => ({ value: s.key, label: t(s.label) }))}
          />
        ) : null,
    }),
    [t, section, allowedKey],
  );

  if (!section) return null;
  return (
    <PageHubContext.Provider value={hub}>
      <Suspense fallback={<PageSkeleton />}>
        {section === 'list' && <Branches />}
        {section === 'contract' && <Franchise />}
        {section === 'cases' && <BranchCases />}
        {section === 'orders' && <MaterialOrders />}
        {section === 'recruit' && <Crm key="FRANCHISE" pipeline="FRANCHISE" />}
        {section === 'settlement' && <BranchStatements />}
      </Suspense>
    </PageHubContext.Provider>
  );
}
