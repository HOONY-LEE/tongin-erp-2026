import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PageSkeleton, SegmentedControl } from '../components/ui';
import { useMenuLabel } from '../lib/menu';
import { PageHubContext } from '../lib/pageHub';

const PaymentConfirm = lazy(() => import('./PaymentConfirm'));
const Receivables = lazy(() => import('./Receivables'));
const MonthlyInflow = lazy(() => import('./MonthlyInflow'));

const SECTIONS = [
  { key: 'deposits', label: 'csettle.deposits', perm: 'PAYMENT.READ' },
  { key: 'receivables', label: 'csettle.receivables', perm: 'SETTLEMENT.READ' },
  { key: 'monthly', label: 'csettle.monthly', perm: 'SETTLEMENT.READ' },
] as const;

/**
 * 고객 정산 — 고객 계약의 돈: 입금확인(계약금·잔금)·미수금·월별 입금을 한 메뉴에 탭으로.
 * 권한이 있는 탭만 보인다(지점·상담팀은 입금확인만). 탭은 주소의 ?section= 에 남는다.
 */
export default function CustomerSettlement() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const menuLabel = useMenuLabel();
  const [params, setParams] = useSearchParams();
  const allowed = SECTIONS.filter((s) => can(s.perm));
  const section = (allowed.find((s) => s.key === params.get('section')) ?? allowed[0])?.key;

  const allowedKey = allowed.map((s) => s.key).join();
  const hub = useMemo(
    () => ({
      title: menuLabel('customer-settlement'),
      tabs:
        allowed.length > 1 ? (
          <SegmentedControl
            value={section}
            // 탭을 바꾸면 앞 화면의 상세 주소는 버린다
            onChange={(v) => setParams(new URLSearchParams({ section: v }), { replace: true })}
            options={allowed.map((s) => ({ value: s.key, label: t(s.label) }))}
          />
        ) : null,
    }),
    [t, menuLabel, section, allowedKey],
  );

  if (!section) return null;
  return (
    <PageHubContext.Provider value={hub}>
      <Suspense fallback={<PageSkeleton />}>
        {section === 'deposits' && <PaymentConfirm />}
        {section === 'receivables' && <Receivables />}
        {section === 'monthly' && <MonthlyInflow />}
      </Suspense>
    </PageHubContext.Provider>
  );
}
