import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { isBranchAccount } from '@tongin/shared';
import { useAuth } from '../auth/AuthContext';
import { PageSkeleton, SegmentedControl } from '../components/ui';
import { PageHubContext } from '../lib/pageHub';
import Materials from './Materials';

const MaterialOrders = lazy(() => import('./MaterialOrders'));

/** 자재/재고 — 가맹점 계정은 '재고'(우리 지점 자재)와 '본사 발주'를 탭으로 본다. 본사는 재고만(발주는 가맹점 관리에) */
export default function MaterialsHub() {
  const { t } = useTranslation();
  const branch = isBranchAccount(useAuth().user);
  const [params, setParams] = useSearchParams();
  const tab = branch && params.get('tab') === 'orders' ? 'orders' : 'stock';
  const hub = useMemo(
    () =>
      branch
        ? {
            title: t('nav.materials'),
            tabs: (
              <SegmentedControl
                value={tab}
                onChange={(v) => setParams(v === 'orders' ? { tab: v } : {}, { replace: true })}
                options={[
                  { value: 'stock', label: t('nav.branchStock') },
                  { value: 'orders', label: t('nav.branchOrders') },
                ]}
              />
            ),
          }
        : null,
    [branch, tab, t, setParams],
  );
  return (
    <PageHubContext.Provider value={hub}>
      <Suspense fallback={<PageSkeleton />}>
        {tab === 'orders' ? <MaterialOrders /> : <Materials />}
      </Suspense>
    </PageHubContext.Provider>
  );
}
