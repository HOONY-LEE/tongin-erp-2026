import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { LedgerBranch, LedgerCategory, LedgerEntryRow } from '@tongin/shared';
import { nextDay } from '../components/settlement/IssueModal';
import {
  Button,
  ConfirmModal,
  DataTable,
  DatePicker,
  Input,
  ListPage,
  Modal,
  SearchInput,
  SegmentedControl,
  useToast,
  type Column,
  type Row,
} from '../components/ui';
import { api, ApiError } from '../lib/api';
import { usePageHub } from '../lib/pageHub';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import styles from './branchLedger.module.css';

const won = (v: number) => v.toLocaleString();
const today = () => new Date().toLocaleDateString('sv-SE');

/** 가맹점 정산 > 정산 내역 — 왼쪽 가맹점 목록, 오른쪽 그 가맹점과 주고받은 돈(직접 넣는다) */
export default function BranchLedger({
  seq,
  branch,
  onBranch,
  onStatement,
}: {
  /** 바뀌면 다시 불러온다(정산서 발행·취소 뒤) */
  seq: number;
  branch: string | null;
  onBranch: (id: string) => void;
  onStatement: (id: string, orgUnitId: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const hub = usePageHub();
  const { updatedAt, touch } = useUpdatedAt();
  const [branches, setBranches] = useState<LedgerBranch[]>([]);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<LedgerEntryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<LedgerEntryRow | 'new' | null>(null);
  const [del, setDel] = useState<LedgerEntryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const cur = branches.find((b) => b.orgUnitId === branch) ?? branches[0] ?? null;
  const curId = cur?.orgUnitId ?? null;

  // 주소에 지점이 없으면 맨 위 지점으로 — '정산서 발행하기'도 이 지점으로 열린다
  useEffect(() => {
    if (!branch && curId) onBranch(curId);
  }, [branch, curId, onBranch]);

  const fail = useCallback(
    (e: unknown) =>
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.loadFailed') }),
    [t, toast],
  );
  const loadBranches = useCallback(async () => {
    try {
      setBranches(await api<LedgerBranch[]>('/settlements/ledger-branches'));
    } catch (e) {
      fail(e);
    }
  }, [fail]);
  useEffect(() => {
    void loadBranches();
  }, [loadBranches, seq]);

  const loadRows = useCallback(async () => {
    if (!curId) return;
    try {
      setRows(await api<LedgerEntryRow[]>(`/settlements/ledger/${curId}`));
      touch();
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }, [curId, fail, touch]);
  useEffect(() => {
    // 지점을 빨리 바꿔도 늦게 온 앞 지점 내역이 덮지 않게
    let live = true;
    if (!curId) return;
    setLoading(true);
    setRows([]);
    api<LedgerEntryRow[]>(`/settlements/ledger/${curId}`)
      .then((r) => {
        if (!live) return;
        setRows(r);
        touch();
      })
      .catch((e: unknown) => live && fail(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [curId, seq, fail, touch]);
  const reload = async () => {
    await Promise.all([loadBranches(), loadRows()]);
  };

  const remove = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await api(`/settlements/ledger/${del.id}`, { method: 'DELETE' });
      setDel(null);
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const kindLabel = useCallback(
    (c: LedgerCategory) =>
      c === 'branchToHq' || c === 'hqToBranch' ? t(`stmt.dir.${c}`) : t(`stmt.cat.${c}`),
    [t],
  );
  const columns: Column[] = useMemo(
    () => [
      { title: t('stmt.settleDate'), dataIndex: 'date', width: 120 },
      {
        title: t('stmt.kind'),
        dataIndex: 'category',
        width: 200,
        render: (r) => (
          <span className={`${styles.kind} ${styles[r.category as string] ?? ''}`}>
            {kindLabel(r.category as LedgerCategory)}
          </span>
        ),
        exportValue: (r) => kindLabel(r.category as LedgerCategory),
      },
      { title: t('stmt.memoCol'), dataIndex: 'memo', flex: 1, minWidth: 160 },
      {
        title: t('stmt.amountCol'),
        dataIndex: 'amount',
        numeric: true,
        width: 140,
        render: (r) => <b>{won(r.amount as number)}</b>,
        exportValue: (r) => r.amount as number,
      },
      { title: t('stmt.payInfo'), dataIndex: 'paymentInfo', flex: 1, minWidth: 160 },
      {
        title: '',
        dataIndex: 'action',
        width: 110,
        mask: false,
        render: (r) => {
          const e = r as unknown as LedgerEntryRow;
          return (
            <span className={styles.act} onClick={(x) => x.stopPropagation()}>
              {e.statementId ? (
                <button
                  type="button"
                  className={styles.link}
                  title={e.statementNo ?? undefined}
                  onClick={() => curId && onStatement(e.statementId!, curId)}
                >
                  {t('stmt.inStatement')}
                </button>
              ) : (
                <>
                  <button type="button" aria-label={t('stmt.edit')} onClick={() => setEdit(e)}>
                    <Pencil size={14} />
                  </button>
                  <button type="button" aria-label={t('stmt.delete')} onClick={() => setDel(e)}>
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </span>
          );
        },
        exportValue: () => '',
      },
    ],
    [t, kindLabel, curId, onStatement],
  );
  const shown = branches.filter((b) => b.name.includes(q.trim()));

  return (
    <ListPage
      fit
      title={hub?.title ?? t('stmt.tabLedger')}
      footer={hub?.tabs}
      actions={hub?.actions}
      onRefresh={reload}
      updatedAt={updatedAt}
    >
      <div className={styles.split}>
        <aside className={styles.side}>
          <SearchInput value={q} onChange={setQ} placeholder={t('stmt.findBranch')} />
          <div className={styles.list} role="listbox" aria-label={t('stmt.branch')}>
            {shown.map((b) => (
              <button
                key={b.orgUnitId}
                type="button"
                role="option"
                aria-selected={b.orgUnitId === curId}
                className={b.orgUnitId === curId ? styles.on : undefined}
                onClick={() => onBranch(b.orgUnitId)}
              >
                <span>{b.name}</span>
                {b.closing != null && (
                  <small className={b.closing < 0 ? styles.neg : undefined}>{won(b.closing)}</small>
                )}
              </button>
            ))}
            {!shown.length && branches.length > 0 && <p>{t('stmt.noBranch')}</p>}
          </div>
        </aside>
        <section className={styles.main}>
          {cur && (
            <header className={styles.head}>
              <h3>{cur.name}</h3>
              <span>
                {cur.lastUntil
                  ? t('stmt.lastIssued', { v0: cur.lastUntil, v1: won(cur.closing ?? 0) })
                  : t('stmt.neverIssued')}
              </span>
              <span>{t('stmt.openSum', { v0: won(cur.branchToHq), v1: won(cur.hqToBranch) })}</span>
            </header>
          )}
          <DataTable
            key={curId ?? ''}
            fit
            columns={columns}
            rows={rows as unknown as Row[]}
            loading={loading}
            exportable
            exportFileName={`${cur?.name ?? ''} ${t('stmt.tabLedger')}`}
            toolbarActions={
              <Button size="sm" variant="primary" disabled={!cur} onClick={() => setEdit('new')}>
                <Plus size={14} />
                {t('stmt.addEntry')}
              </Button>
            }
          />
        </section>
      </div>
      {edit && cur && (
        <EntryModal
          branch={cur}
          row={edit === 'new' ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            setEdit(null);
            await reload();
          }}
        />
      )}
      <ConfirmModal
        open={!!del}
        title={t('stmt.delete')}
        message={
          del
            ? t('stmt.deleteQ', { v0: del.date, v1: kindLabel(del.category), v2: won(del.amount) })
            : ''
        }
        confirmLabel={t('stmt.delete')}
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onClose={() => setDel(null)}
      />
    </ListPage>
  );
}

/** 정산 내역 넣기·고치기 */
function EntryModal({
  branch,
  row,
  onClose,
  onSaved,
}: {
  branch: LedgerBranch;
  row: LedgerEntryRow | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const first = nextDay(branch);
  const [date, setDate] = useState(row?.date ?? (today() < first ? first : today()));
  const [category, setCategory] = useState<LedgerCategory>(row?.category ?? 'branchToHq');
  const [amount, setAmount] = useState(row ? won(row.amount) : '');
  const [memo, setMemo] = useState(row?.memo ?? '');
  const [payInfo, setPayInfo] = useState(row?.paymentInfo ?? '');
  const [busy, setBusy] = useState(false);
  const twoWay = category === 'branchToHq' || category === 'hqToBranch';
  const save = async () => {
    setBusy(true);
    try {
      const body = {
        date,
        category,
        amount: Number(amount.replace(/,/g, '')),
        memo,
        paymentInfo: payInfo,
      };
      await api(row ? `/settlements/ledger/${row.id}` : '/settlements/ledger', {
        method: row ? 'PATCH' : 'POST',
        body: JSON.stringify(row ? body : { ...body, orgUnitId: branch.orgUnitId }),
      });
      toast({ type: 'success', title: t('stmt.saved') });
      await onSaved();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.saveFailed') });
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={t(row ? 'stmt.editEntry' : 'stmt.addEntry')}
      description={branch.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('stmt.close')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!Number(amount.replace(/,/g, ''))}
            onClick={() => void save()}
          >
            {t('stmt.save')}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <div>
          <span>{t('stmt.settleDate')}</span>
          <DatePicker
            value={date}
            min={first}
            clearable={false}
            onChange={(v) => v && setDate(v)}
          />
        </div>
        <div>
          <span>{t('stmt.kind')}</span>
          {twoWay ? (
            <SegmentedControl
              value={category}
              onChange={(v) => setCategory(v as LedgerCategory)}
              options={(['branchToHq', 'hqToBranch'] as const).map((c) => ({
                value: c,
                label: t(`stmt.dir.${c}`),
              }))}
            />
          ) : (
            <b>{t(`stmt.cat.${category}`)}</b>
          )}
        </div>
        <label>
          <span>{t('stmt.amountCol')}</span>
          <Input
            inputMode="numeric"
            value={amount}
            onChange={(e) => {
              // 가맹비·조정 같은 다른 항목만 − 금액을 쓸 수 있다
              const neg = !twoWay && e.target.value.trim().startsWith('-');
              const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
              setAmount((neg ? '-' : '') + (digits ? won(Number(digits)) : ''));
            }}
          />
        </label>
        <label>
          <span>{t('stmt.memoCol')}</span>
          <Input value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)} />
        </label>
        <label>
          <span>{t('stmt.payInfo')}</span>
          <Input
            value={payInfo}
            maxLength={200}
            placeholder={t('stmt.payInfoPh')}
            onChange={(e) => setPayInfo(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}
