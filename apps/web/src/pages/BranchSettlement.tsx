import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { FilePlus2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { IssueModal } from '../components/settlement/IssueModal';
import { StatementModal, type StatementTarget } from '../components/settlement/StatementModal';
import { Button, PageSkeleton, SegmentedControl } from '../components/ui';
import { useMenuLabel } from '../lib/menu';
import { PageHubContext } from '../lib/pageHub';

const BranchLedger = lazy(() => import('./BranchLedger'));
const BranchStatements = lazy(() => import('./BranchStatements'));
const BranchCommission = lazy(() => import('./BranchCommission'));

/**
 * 가맹점 정산 — 정산 내역(왼쪽 가맹점, 오른쪽 주고받은 돈)과 월별 정산서.
 * '정산서 발행하기'는 어느 탭에서나 지점·기간을 골라 발행한다. 발행 권한이 없으면 정산서 보기만.
 */
export default function BranchSettlement() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const menuLabel = useMenuLabel();
  const canIssue = can('SETTLEMENT.CREATE');
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab = !canIssue
    ? 'statements'
    : asked === 'statements' || asked === 'commission'
      ? asked
      : 'ledger';
  const branch = params.get('branch');
  const [asking, setAsking] = useState(false);
  const [target, setTarget] = useState<StatementTarget | null>(null);
  /** 발행·취소 뒤 탭 화면을 다시 불러온다 */
  const [seq, setSeq] = useState(0);

  const hub = useMemo(
    () => ({
      title: menuLabel('branch-settlement'),
      tabs: canIssue ? (
        <SegmentedControl
          value={tab}
          onChange={(v) =>
            setParams(
              (p) => {
                p.set('tab', v);
                p.delete('detail');
                return p;
              },
              { replace: true },
            )
          }
          options={[
            { value: 'ledger', label: t('stmt.tabLedger') },
            { value: 'statements', label: t('stmt.tabStatements') },
            { value: 'commission', label: t('stmt.tabCommission') },
          ]}
        />
      ) : null,
      actions: canIssue ? (
        <Button variant="primary" onClick={() => setAsking(true)}>
          <FilePlus2 size={15} />
          {t('stmt.issueOne')}
        </Button>
      ) : undefined,
    }),
    [t, menuLabel, canIssue, tab, setParams],
  );

  return (
    <PageHubContext.Provider value={hub}>
      <Suspense fallback={<PageSkeleton />}>
        {tab === 'ledger' ? (
          <BranchLedger
            seq={seq}
            branch={branch}
            onBranch={(id) =>
              setParams(
                (p) => {
                  p.set('branch', id);
                  return p;
                },
                { replace: true },
              )
            }
            onStatement={(id, orgUnitId) => setTarget({ id, orgUnitId, month: '', until: '' })}
          />
        ) : tab === 'commission' ? (
          <BranchCommission />
        ) : (
          <BranchStatements key={seq} />
        )}
      </Suspense>
      {asking && (
        <IssueModal
          branch={tab === 'ledger' ? branch : null}
          onClose={() => setAsking(false)}
          onNext={(x) => {
            setAsking(false);
            setTarget(x);
          }}
        />
      )}
      {target && (
        <StatementModal
          target={target}
          onClose={() => setTarget(null)}
          onChanged={() => setSeq((n) => n + 1)}
        />
      )}
    </PageHubContext.Provider>
  );
}
