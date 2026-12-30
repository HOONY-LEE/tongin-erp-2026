import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATEMENT_START_MONTH, monthEnd, type LedgerBranch } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, DatePicker, Modal, useToast } from '../ui';
import { BranchPick } from '../closure/BranchPick';
import type { StatementTarget } from './StatementModal';
import styles from './issueModal.module.css';

export const FIRST_DAY = `${STATEMENT_START_MONTH}-01`;
export const dayAfter = (d: string) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** 이 지점에서 다음에 정산할 첫날 — 마지막 정산서가 끝난 다음 날 */
export const nextDay = (b?: LedgerBranch | null) => {
  const d = b?.lastUntil ? dayAfter(b.lastUntil) : FIRST_DAY;
  return d < FIRST_DAY ? FIRST_DAY : d;
};

/** 정산서 발행하기 — 어느 지점에, 언제부터 언제까지. 다음에서 정산서를 보고 발행한다 */
export function IssueModal({
  branch,
  onClose,
  onNext,
}: {
  branch: string | null;
  onClose: () => void;
  onNext: (t: StatementTarget) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [list, setList] = useState<LedgerBranch[]>([]);
  const [id, setId] = useState<string | null>(branch);
  const [range, setRange] = useState<{ from: string; until: string } | null>(null);
  useEffect(() => {
    api<LedgerBranch[]>('/settlements/ledger-branches')
      .then(setList)
      .catch((e: unknown) =>
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.loadFailed') }),
      );
  }, [t, toast]);
  const cur = list.find((b) => b.orgUnitId === id) ?? null;
  const first = nextDay(cur);
  const from = range?.from ?? first;
  const until = range?.until ?? monthEnd(from.slice(0, 7));
  const bad = from > until;

  return (
    <Modal
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={t('stmt.issueOne')}
      description={t('stmt.issueDesc')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('stmt.close')}
          </Button>
          <Button
            variant="primary"
            disabled={!cur || bad}
            onClick={() =>
              cur &&
              onNext({ orgUnitId: cur.orgUnitId, id: null, month: until.slice(0, 7), from, until })
            }
          >
            {t('stmt.issueNext')}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <div>
          <span>{t('stmt.branch')}</span>
          <BranchPick
            size="lg"
            placeholder={t('stmt.pickBranch')}
            value={id}
            onChange={(v) => {
              setId(v);
              setRange(null);
            }}
            branches={list.map((b) => ({ id: b.orgUnitId, name: b.name }))}
          />
        </div>
        <div>
          <span>{t('stmt.periodCol')}</span>
          <div className={styles.range}>
            <DatePicker
              aria-label={t('stmt.fromDay')}
              value={from}
              min={first}
              clearable={false}
              onChange={(v) =>
                v && setRange({ from: v, until: v > until ? monthEnd(v.slice(0, 7)) : until })
              }
            />
            <i>~</i>
            <DatePicker
              aria-label={t('stmt.until')}
              value={until}
              min={from}
              clearable={false}
              onChange={(v) => v && setRange({ from, until: v })}
            />
          </div>
        </div>
        {cur?.lastUntil && (
          <p>
            {t('stmt.lastIssued', { v0: cur.lastUntil, v1: (cur.closing ?? 0).toLocaleString() })}
          </p>
        )}
      </div>
    </Modal>
  );
}
