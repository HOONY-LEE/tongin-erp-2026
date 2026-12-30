import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PageSkeleton, SegmentedControl } from '../components/ui';
import { useMenuLabel } from '../lib/menu';
import { PageHubContext } from '../lib/pageHub';

const Leads = lazy(() => import('./Leads'));
const Crm = lazy(() => import('./Crm'));

const SECTIONS = [
  { key: 'leads', label: 'b2bm.leads', perm: 'LEAD.READ' },
  { key: 'sales', label: 'b2bm.sales', perm: 'B2B_CRM.READ' },
] as const;

/**
 * 기업이전 — 기업이전 접수(옛 CS에서 기업이전팀이 맡은 접수 포함)와 기업 영업(업체별 상담·견적·수주)을 탭으로.
 * 제휴사·전속사는 '제휴·전속' 메뉴에서.
 */
export default function B2bMove() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const menuLabel = useMenuLabel();
  const [params, setParams] = useSearchParams();
  const allowed = SECTIONS.filter((s) => can(s.perm));
  // 영업 상세 주소(?detail=)만 달고 온 옛 링크는 영업 탭으로
  const asked = params.get('section') ?? (params.has('detail') ? 'sales' : null);
  const section = (allowed.find((s) => s.key === asked) ?? allowed[0])?.key;
  const allowedKey = allowed.map((s) => s.key).join();
  const hub = useMemo(
    () => ({
      title: menuLabel('partner-mgmt'),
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
    [t, menuLabel, section, allowedKey],
  );
  if (!section) return null;
  return (
    <PageHubContext.Provider value={hub}>
      <Suspense fallback={<PageSkeleton />}>
        {section === 'leads' ? <Leads key="B2B" b2b /> : <Crm key="B2B" pipeline="B2B" />}
      </Suspense>
    </PageHubContext.Provider>
  );
}
