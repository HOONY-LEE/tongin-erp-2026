import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Printer, Send, Settings2, Trash2, X } from 'lucide-react';
import { Button, Input, Modal, Switch, useToast } from '@sunghoon_lee/akron-ui';
import { Select } from '../components/ui/Select';
import {
  LEDGER_CATEGORIES,
  STATEMENT_START_MONTH,
  monthEnd,
  type LedgerCategory,
  type MoveTier,
  type SettlementSettingData,
  type StatementDoc,
  type StatementMonthRow,
} from '@tongin/shared';
import {
  ConfirmModal,
  DataTable,
  DatePicker,
  ListPage,
  StatusBadge,
  type Column,
  type Row,
  type StatusMap,
} from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { api, ApiError } from '../lib/api';
import { usePageHub } from '../lib/pageHub';
import { fmtDateTime } from '../lib/dateFormat';
import { statementHtml, statementTitle } from '../lib/statementSheet';
import styles from './branchStatements.module.css';

const won = (v: number) => v.toLocaleString();
const today = () => new Date().toLocaleDateString('sv-SE');

interface SendPreview {
  to: string | null;
  message: string;
  problems: string[];
}

/** 직접 넣기 — 입금·지급·가맹비·보증금·기타·조정 */
function EntryForm({
  doc,
  canEdit,
  onChanged,
}: {
  doc: StatementDoc;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const end = doc.until;
  const [category, setCategory] = useState<LedgerCategory>('branchToHq');
  const [date, setDate] = useState(() =>
    today().slice(0, 7) === doc.month ? today() : `${doc.month}-01`,
  );
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await onChanged();
      return true;
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.saveFailed') });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const ok = await run(() =>
      api('/settlements/ledger', {
        method: 'POST',
        body: JSON.stringify({
          orgUnitId: doc.orgUnitId,
          date,
          category,
          amount: Number(amount.replace(/,/g, '')),
          memo: memo || undefined,
        }),
      }),
    );
    if (ok) {
      setAmount('');
      setMemo('');
    }
  };
  if (!canEdit) return null;
  return (
    <section className={styles.entries}>
      <h4>{t('stmt.entryTitle')}</h4>
      <p>{t('stmt.entryHint')}</p>
      {doc.entries.map((e) => (
        <div key={e.id} className={styles.entry}>
          <span>{e.date}</span>
          <b>{t(`stmt.cat.${e.category}`)}</b>
          <span className={styles.entryMemo}>{e.memo}</span>
          <strong>{won(e.amount)}</strong>
          <button
            type="button"
            aria-label={t('stmt.remove')}
            disabled={busy}
            onClick={() => void run(() => api(`/settlements/ledger/${e.id}`, { method: 'DELETE' }))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <div className={styles.entryNew}>
        <Select
          value={category}
          onValueChange={(v) => setCategory(v as LedgerCategory)}
          options={LEDGER_CATEGORIES.map((c) => ({ value: c, label: t(`stmt.cat.${c}`) }))}
        />
        <DatePicker value={date} max={end} onChange={(v) => v && setDate(v)} />
        <Input
          inputMode="numeric"
          value={amount}
          placeholder={t('stmt.entryAmount')}
          onChange={(e) => {
            const neg = e.target.value.trim().startsWith('-');
            const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
            setAmount((neg ? '-' : '') + (digits ? Number(digits).toLocaleString() : ''));
          }}
        />
        <Input
          value={memo}
          maxLength={200}
          placeholder={t('stmt.entryMemo')}
          onChange={(e) => setMemo(e.target.value)}
        />
        <Button
          variant="secondary"
          loading={busy}
          disabled={!Number(amount.replace(/,/g, ''))}
          onClick={() => void add()}
        >
          {t('stmt.entryAdd')}
        </Button>
      </div>
    </section>
  );
}

/** 수수료 설정 */
function SettingModal({ onClose, readOnly }: { onClose: () => void; readOnly: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState<SettlementSettingData | null>(null);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<{ code: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{
      setting: SettlementSettingData;
      branches: { id: string; name: string }[];
      products: { code: string; name: string }[];
    }>('/settlements/statement-setting')
      .then((r) => {
        setData(r.setting);
        setBranches(r.branches);
        setProducts(r.products ?? []);
      })
      .catch(() => toast({ type: 'error', title: t('stmt.loadFailed') }));
  }, [t, toast]);
  const save = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await api('/settlements/statement-setting', { method: 'PUT', body: JSON.stringify(data) });
      toast({ type: 'success', title: t('stmt.saved') });
      onClose();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.saveFailed') });
    } finally {
      setBusy(false);
    }
  };
  const pct = (v: number) => String(Math.round(v * 1000) / 10);
  const fromPct = (s: string) => Math.min(100, Math.max(0, Number(s) || 0)) / 100;
  const rates = data ? Object.entries(data.branchMoveRates) : [];
  const nameOf = (id: string) => branches.find((b) => b.id === id)?.name ?? id.slice(0, 8);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('stmt.setTitle')}
      description={readOnly ? t('stmt.setReadOnly') : t('stmt.setDesc')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('stmt.close')}
          </Button>
          {!readOnly && (
            <Button variant="primary" loading={busy} disabled={!data} onClick={() => void save()}>
              {t('stmt.save')}
            </Button>
          )}
        </>
      }
    >
      {data && (
        <fieldset disabled={readOnly} className={styles.form}>
          <label>
            <span>{t('stmt.tossFeeCapital')}</span>
            <Input
              type="number"
              value={String(data.tossFee.capital)}
              onChange={(e) =>
                setData({
                  ...data,
                  tossFee: { ...data.tossFee, capital: Number(e.target.value) || 0 },
                })
              }
            />
          </label>
          <label>
            <span>{t('stmt.tossFeeLocal')}</span>
            <Input
              type="number"
              value={String(data.tossFee.local)}
              onChange={(e) =>
                setData({
                  ...data,
                  tossFee: { ...data.tossFee, local: Number(e.target.value) || 0 },
                })
              }
            />
          </label>
          <div className={styles.switchRow}>
            <span>{t('stmt.tossFeeOnCanceled')}</span>
            <Switch
              checked={data.tossFeeOnCanceled}
              onCheckedChange={(v) => setData({ ...data, tossFeeOnCanceled: v })}
            />
          </div>
          <div className={styles.rates}>
            <span>{t('stmt.tiers')}</span>
            <small>{t('stmt.tiersHint')}</small>
            {data.moveTiers.map((tier, i) => {
              const last = i === data.moveTiers.length - 1;
              const setTier = (patch: Partial<MoveTier>) =>
                setData({
                  ...data,
                  moveTiers: data.moveTiers.map((x, k) => (k === i ? { ...x, ...patch } : x)),
                });
              return (
                <div key={i} className={styles.rateRow}>
                  <b>
                    {last
                      ? t('stmt.tierRest', {
                          v0: won(data.moveTiers[i - 1]?.upTo ?? 0),
                        })
                      : t('stmt.tierUpTo')}
                  </b>
                  {!last && (
                    <Input
                      type="number"
                      value={String(tier.upTo ?? '')}
                      onChange={(e) => setTier({ upTo: Number(e.target.value) || 0 })}
                    />
                  )}
                  <Input
                    type="number"
                    value={pct(tier.rate)}
                    onChange={(e) => setTier({ rate: fromPct(e.target.value) })}
                  />
                  <span>%</span>
                  <button
                    type="button"
                    aria-label={t('stmt.remove')}
                    disabled={data.moveTiers.length <= 1}
                    onClick={() => {
                      const next = data.moveTiers.filter((_, k) => k !== i);
                      next[next.length - 1] = { ...next[next.length - 1], upTo: null };
                      setData({ ...data, moveTiers: next });
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const prev = data.moveTiers.slice(0, -1);
                const lastTier = data.moveTiers[data.moveTiers.length - 1];
                const lastUpTo = prev[prev.length - 1]?.upTo ?? 0;
                setData({
                  ...data,
                  moveTiers: [
                    ...prev,
                    { upTo: lastUpTo + 10000, rate: lastTier.rate },
                    { upTo: null, rate: lastTier.rate },
                  ],
                });
              }}
            >
              {t('stmt.addTier')}
            </Button>
          </div>
          <label>
            <span>{t('stmt.smallMoveLimit')}</span>
            <Input
              type="number"
              value={String(data.smallMoveLimit)}
              onChange={(e) => setData({ ...data, smallMoveLimit: Number(e.target.value) || 0 })}
            />
          </label>
          <label>
            <span>{t('stmt.smallMoveRate')}</span>
            <Input
              type="number"
              value={pct(data.smallMoveRate)}
              onChange={(e) => setData({ ...data, smallMoveRate: fromPct(e.target.value) })}
            />
            <small>{t('stmt.smallMoveHint')}</small>
          </label>
          <div className={styles.switchRow}>
            <span>{t('stmt.moveVatExcluded')}</span>
            <Switch
              checked={data.moveVatExcluded}
              onCheckedChange={(v) => setData({ ...data, moveVatExcluded: v })}
            />
          </div>
          <div className={styles.rates}>
            <span>{t('stmt.workShare')}</span>
            <small>{t('stmt.workShareHint')}</small>
          </div>
          <label>
            <span>{t('stmt.workShareRate')}</span>
            <Input
              type="number"
              value={pct(data.workShareRate)}
              onChange={(e) => setData({ ...data, workShareRate: fromPct(e.target.value) })}
            />
          </label>
          <label>
            <span>{t('stmt.workShareSmallLimit')}</span>
            <Input
              type="number"
              value={String(data.workShareSmallLimit)}
              onChange={(e) =>
                setData({ ...data, workShareSmallLimit: Number(e.target.value) || 0 })
              }
            />
          </label>
          <label>
            <span>{t('stmt.workShareSmallRate')}</span>
            <Input
              type="number"
              value={pct(data.workShareSmallRate)}
              onChange={(e) => setData({ ...data, workShareSmallRate: fromPct(e.target.value) })}
            />
          </label>
          <label>
            <span>{t('stmt.moveRate')}</span>
            <Input
              type="number"
              value={pct(data.moveRate)}
              onChange={(e) => setData({ ...data, moveRate: fromPct(e.target.value) })}
            />
            <small>{t('stmt.moveRateHint')}</small>
          </label>
          <div className={styles.rates}>
            <span>{t('stmt.productRates')}</span>
            {Object.entries(data.productMoveRates).map(([code, r]) => (
              <div key={code} className={styles.rateRow}>
                <b>{products.find((x) => x.code === code)?.name ?? code}</b>
                <Input
                  type="number"
                  value={pct(r)}
                  onChange={(e) =>
                    setData({
                      ...data,
                      productMoveRates: {
                        ...data.productMoveRates,
                        [code]: fromPct(e.target.value),
                      },
                    })
                  }
                />
                <span>%</span>
                <button
                  type="button"
                  aria-label={t('stmt.remove')}
                  onClick={() => {
                    const next = { ...data.productMoveRates };
                    delete next[code];
                    setData({ ...data, productMoveRates: next });
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <Select
              value=""
              placeholder={t('stmt.addProduct')}
              onValueChange={(code) =>
                code &&
                setData({
                  ...data,
                  productMoveRates: { ...data.productMoveRates, [code]: 0.15 },
                })
              }
              options={products
                .filter((x) => !(x.code in data.productMoveRates))
                .map((x) => ({ value: x.code, label: x.name }))}
            />
          </div>
          <div className={styles.rates}>
            <span>{t('stmt.branchRates')}</span>
            {rates.map(([id, r]) => (
              <div key={id} className={styles.rateRow}>
                <b>{nameOf(id)}</b>
                <Input
                  type="number"
                  value={pct(r)}
                  onChange={(e) =>
                    setData({
                      ...data,
                      branchMoveRates: { ...data.branchMoveRates, [id]: fromPct(e.target.value) },
                    })
                  }
                />
                <span>%</span>
                <button
                  type="button"
                  aria-label={t('stmt.remove')}
                  onClick={() => {
                    const next = { ...data.branchMoveRates };
                    delete next[id];
                    setData({ ...data, branchMoveRates: next });
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <Select
              value=""
              placeholder={t('stmt.addBranch')}
              onValueChange={(id) =>
                id &&
                setData({
                  ...data,
                  branchMoveRates: { ...data.branchMoveRates, [id]: data.moveRate },
                })
              }
              options={branches
                .filter((b) => !(b.id in data.branchMoveRates))
                .map((b) => ({ value: b.id, label: b.name }))}
            />
          </div>
        </fieldset>
      )}
    </Modal>
  );
}

/**
 * 가맹점 관리 > 정산 — 지점마다 한 달에 한 장. 달을 고르면 지점별 계산이 나오고, 눌러서 정산서를 보고 발행·인쇄한다.
 * 새 시스템을 쓰기 전 달은 옛 CS에서 옮긴 정산(보기만). 지점 사람은 자기 지점의 발행된 정산서만 본다.
 */
export default function BranchStatements() {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const hub = usePageHub();
  const canIssue = can('SETTLEMENT.CREATE');
  const canUpdate = can('SETTLEMENT.UPDATE');
  const canSetting = can('SETTLEMENT.SETTING');
  const thisMonth = today().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  /** 정산 기간의 끝 — 보통 그 달 말일, 달 중간까지만 정산할 수도 있다 */
  const [until, setUntil] = useState(() => monthEnd(thisMonth));
  const pickMonth = (m: string) => {
    setMonth(m);
    setUntil(monthEnd(m));
  };
  const [sendMsg, setSendMsg] = useState<SendPreview | null>(null);
  const [askSendAll, setAskSendAll] = useState(false);
  const [rows, setRows] = useState<StatementMonthRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [doc, setDoc] = useState<StatementDoc | null>(null);
  const [memo, setMemo] = useState('');
  const [setting, setSetting] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const [askCancel, setAskCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const fail = useCallback(
    (
      e: unknown,
      key: 'stmt.loadFailed' | 'stmt.issueFailed' | 'stmt.changeFailed' | 'stmt.sendFailed',
    ) => toast({ type: 'error', title: e instanceof ApiError ? e.message : t(key) }),
    [t, toast],
  );
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(
        await api<StatementMonthRow[]>(
          canIssue
            ? `/settlements/statement-month?month=${month}&until=${until}`
            : '/settlements/statements',
        ),
      );
      setUpdatedAt(new Date());
    } catch (e) {
      fail(e, 'stmt.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [canIssue, month, until, fail]);
  useEffect(() => {
    void load();
  }, [load]);

  const open = async (orgUnitId: string, id: string | null) => {
    try {
      setMemo('');
      setDoc(
        await api<StatementDoc>(
          id
            ? `/settlements/statements/${id}`
            : `/settlements/statement-month/${orgUnitId}?month=${month}&until=${until}`,
        ),
      );
    } catch (e) {
      fail(e, 'stmt.loadFailed');
    }
  };
  const issue = async (orgUnitIds?: string[]) => {
    setBusy(true);
    try {
      const r = await api<{ issued: { id: string }[] }>('/settlements/statements', {
        method: 'POST',
        body: JSON.stringify({ month, until, orgUnitIds, memo: orgUnitIds ? memo : undefined }),
      });
      toast({ type: 'success', title: t('stmt.issuedN', { v0: r.issued.length }) });
      setAskAll(false);
      if (orgUnitIds && r.issued.length === 1) await open(orgUnitIds[0], r.issued[0].id);
      await load();
    } catch (e) {
      fail(e, 'stmt.issueFailed');
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!doc?.id) return;
    setBusy(true);
    try {
      await api(`/settlements/statements/${doc.id}/cancel`, { method: 'POST' });
      setAskCancel(false);
      setDoc(null);
      toast({ type: 'success', title: t('stmt.changed') });
      await load();
    } catch (e) {
      fail(e, 'stmt.changeFailed');
    } finally {
      setBusy(false);
    }
  };

  const openSend = async () => {
    if (!doc?.id) return;
    try {
      setSendMsg(await api<SendPreview>(`/settlements/statements/${doc.id}/send`));
    } catch (e) {
      fail(e, 'stmt.loadFailed');
    }
  };
  const sendOne = async () => {
    if (!doc?.id) return;
    setBusy(true);
    try {
      const r = await api<{ ok: boolean; reason: string | null }>(
        `/settlements/statements/${doc.id}/send`,
        { method: 'POST' },
      );
      if (!r.ok) throw new Error(r.reason ?? '');
      setSendMsg(null);
      toast({ type: 'success', title: t('stmt.sentN', { v0: 1 }) });
      await open(doc.orgUnitId, doc.id);
      await load();
    } catch (e) {
      fail(e, 'stmt.sendFailed');
    } finally {
      setBusy(false);
    }
  };
  /** 발행했지만 아직 안 보낸 지점 모두에 — 한 곳씩 차례로 */
  const sendAll = async () => {
    setBusy(true);
    let ok = 0;
    const failed: string[] = [];
    for (const r of unsent) {
      try {
        const x = await api<{ ok: boolean }>(`/settlements/statements/${r.statementId}/send`, {
          method: 'POST',
        });
        if (x.ok) ok += 1;
        else failed.push(r.orgUnitName);
      } catch {
        failed.push(r.orgUnitName);
      }
    }
    setBusy(false);
    setAskSendAll(false);
    if (ok) toast({ type: 'success', title: t('stmt.sentN', { v0: ok }) });
    if (failed.length)
      toast({
        type: 'error',
        title: t('stmt.sendFailedN', {
          v0: failed.length,
          v1: failed.slice(0, 5).join(', '),
        }),
      });
    await load();
  };

  const html = useMemo(
    () => (doc ? statementHtml({ ...doc, memo: doc.id ? doc.memo : memo.trim() || null }, t) : ''),
    [doc, memo, t],
  );
  /** 종이 길이만큼 미리 보기 높이를 맞춘다 */
  const fit = () => {
    const f = frame.current;
    if (f?.contentDocument) f.style.height = `${f.contentDocument.body.offsetHeight + 2}px`;
  };

  const STATUS: StatusMap = {
    PENDING: { label: t('stmt.st.PENDING'), color: 'warning' },
    ISSUED: { label: t('stmt.st.ISSUED'), color: 'success' },
    LEGACY: { label: t('stmt.st.LEGACY'), color: 'neutral' },
  };
  const money = (k: keyof StatementMonthRow, title: string, bold = false): Column => ({
    title,
    dataIndex: k,
    numeric: true,
    width: 130,
    render: (r) => {
      const v = r[k] as number;
      const text = <span className={v < 0 ? styles.neg : undefined}>{won(v)}</span>;
      return bold ? <b>{text}</b> : text;
    },
  });
  const count = (k: keyof StatementMonthRow, title: string): Column => ({
    title,
    dataIndex: k,
    numeric: true,
    width: 80,
    render: (r) => t('stmt.countN', { v0: Number(r[k]) }),
  });
  const columns: Column[] = [
    ...(canIssue ? [] : [{ title: t('stmt.month'), dataIndex: 'month', width: 90 } as Column]),
    { title: t('stmt.branch'), dataIndex: 'orgUnitName', flex: 1, minWidth: 130 },
    money('prevBalance', t('stmt.prevBalance')),
    money('chargeTotal', t('stmt.charges')),
    money('depositTotal', t('stmt.deposits')),
    money('closing', t('stmt.closing'), true),
    count('workCount', t('stmt.moveCount')),
    count('tossCount', t('stmt.tossCount')),
    {
      title: t('stmt.status'),
      dataIndex: 'status',
      width: 100,
      render: (r) => <StatusBadge value={r.status as string} map={STATUS} />,
      exportValue: (r) => STATUS[r.status as string]?.label ?? String(r.status),
    },
    {
      title: t('stmt.issuedAt'),
      dataIndex: 'issuedAt',
      width: 150,
      render: (r) => (r.issuedAt ? fmtDateTime(r.issuedAt as string) : '-'),
    },
    ...(canIssue
      ? [
          {
            title: t('stmt.sentAt'),
            dataIndex: 'sentAt',
            width: 150,
            render: (r) => (r.sentAt ? fmtDateTime(r.sentAt as string) : '-'),
          } as Column,
        ]
      : []),
  ];
  const unsent = rows.filter((r) => r.status === 'ISSUED' && !r.sentAt);
  const pending = rows.filter(
    (r) => r.status === 'PENDING' && (r.closing || r.chargeTotal || r.depositTotal),
  );
  const royaltyDiff = pending.filter((r) => r.royaltyWas != null).length;
  const started = month <= thisMonth;

  return (
    <ListPage
      fit
      title={hub?.title ?? t('fmgmt.settlement')}
      footer={hub?.tabs}
      onRefresh={load}
      updatedAt={updatedAt}
    >
      <p className={styles.help}>
        {canIssue && month < STATEMENT_START_MONTH ? t('stmt.helpLegacy') : t('stmt.help')}
      </p>
      <DataTable
        key={month}
        fit
        filters={
          canIssue ? (
            <span className={styles.cutoff}>
              <span>{t('stmt.month')}</span>
              <DatePicker mode="month" value={month} onChange={(v) => v && pickMonth(v)} />
              {month >= STATEMENT_START_MONTH && (
                <>
                  <span title={t('stmt.untilTip')}>{t('stmt.until')}</span>
                  <DatePicker
                    value={until}
                    min={`${month}-01`}
                    max={monthEnd(month)}
                    onChange={(v) => v && setUntil(v)}
                  />
                </>
              )}
            </span>
          ) : undefined
        }
        columns={columns}
        rows={rows as unknown as Row[]}
        loading={loading}
        onRowClick={(r) => void open(r.orgUnitId as string, r.statementId as string | null)}
        toolbarActions={
          canIssue ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setSetting(true)}>
                <Settings2 size={14} />
                {t('stmt.settings')}
              </Button>
              {unsent.length > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setAskSendAll(true)}>
                  <Send size={14} />
                  {t('stmt.sendAll', { v0: unsent.length })}
                </Button>
              )}
              {started && pending.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setAskAll(true)}>
                  <Plus size={14} />
                  {t('stmt.makeAll', { v0: pending.length })}
                </Button>
              )}
            </>
          ) : undefined
        }
        exportable
        exportFileName={`${t('stmt.issued')} ${month}`}
      />

      {doc && (
        <Modal
          open
          size="lg"
          onOpenChange={(o) => !o && setDoc(null)}
          title={statementTitle(doc, t)}
          description={
            doc.id
              ? doc.legacy
                ? t('stmt.st.LEGACY')
                : [doc.statementNo, doc.issuedAt && fmtDateTime(doc.issuedAt), doc.issuedByName]
                    .filter(Boolean)
                    .join(' · ')
              : t('stmt.previewDesc')
          }
          footer={
            <>
              {canUpdate && doc.status === 'ISSUED' && !doc.legacy && (
                <Button variant="ghost" onClick={() => setAskCancel(true)}>
                  {t('stmt.cancel')}
                </Button>
              )}
              <Button variant="ghost" onClick={() => setDoc(null)}>
                {t('stmt.close')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  frame.current?.contentWindow?.focus();
                  frame.current?.contentWindow?.print();
                }}
              >
                <Printer size={14} />
                {t('stmt.print')}
              </Button>
              {doc.id && canIssue && doc.status === 'ISSUED' && !doc.legacy && (
                <Button variant="primary" onClick={() => void openSend()}>
                  <Send size={14} />
                  {t(doc.sentAt ? 'stmt.resend' : 'stmt.send')}
                </Button>
              )}
              {!doc.id && canIssue && (
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={!started}
                  title={started ? undefined : t('stmt.notStarted')}
                  onClick={() => void issue([doc.orgUnitId])}
                >
                  {t('stmt.issue')}
                </Button>
              )}
            </>
          }
        >
          <div className={styles.doc}>
            {!doc.id && doc.prevMissing && <p className={styles.warn}>{t('stmt.prevMissing')}</p>}
            {!doc.id && doc.royaltyWas != null && (
              <p className={styles.warn}>
                {t('stmt.royaltyDiff', {
                  v0: won(doc.royaltyWas),
                  v1: won(doc.form.charges.royalty),
                })}
              </p>
            )}
            {!doc.id && !started && <p className={styles.warn}>{t('stmt.notStarted')}</p>}
            <div className={styles.paper}>
              <iframe ref={frame} title={statementTitle(doc, t)} srcDoc={html} onLoad={fit} />
            </div>
            {!doc.id && (
              <>
                <EntryForm
                  key={doc.orgUnitId}
                  doc={doc}
                  canEdit={canIssue}
                  onChanged={async () => {
                    setDoc(
                      await api<StatementDoc>(
                        `/settlements/statement-month/${doc.orgUnitId}?month=${month}&until=${until}`,
                      ),
                    );
                    void load();
                  }}
                />
                {canIssue && (
                  <label className={styles.memo}>
                    <span>{t('stmt.memo')}</span>
                    <Input value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} />
                  </label>
                )}
              </>
            )}
          </div>
        </Modal>
      )}

      {setting && (
        <SettingModal
          readOnly={!canSetting}
          onClose={() => {
            setSetting(false);
            void load();
          }}
        />
      )}
      <ConfirmModal
        open={askAll}
        title={t('stmt.makeAll', { v0: pending.length })}
        message={[
          royaltyDiff > 0 && t('stmt.royaltyDiffN', { v0: royaltyDiff }),
          t(month === thisMonth ? 'stmt.issueAllEarlyQ' : 'stmt.issueAllQ', {
            v0: pending.length,
          }),
        ]
          .filter(Boolean)
          .join(' ')}
        confirmLabel={t('stmt.issue')}
        busy={busy}
        onConfirm={() => void issue()}
        onClose={() => setAskAll(false)}
      />
      {sendMsg && (
        <Modal
          open
          size="sm"
          onOpenChange={(o) => !o && setSendMsg(null)}
          title={t('stmt.send')}
          description={sendMsg.to ? t('stmt.sendTo', { v0: sendMsg.to }) : undefined}
          footer={
            <>
              <Button variant="ghost" onClick={() => setSendMsg(null)}>
                {t('stmt.close')}
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={sendMsg.problems.length > 0}
                onClick={() => void sendOne()}
              >
                {t('stmt.sendNow')}
              </Button>
            </>
          }
        >
          {sendMsg.problems.map((x) => (
            <p key={x} className={styles.warn}>
              {x}
            </p>
          ))}
          <pre className={styles.sms}>{sendMsg.message}</pre>
        </Modal>
      )}
      <ConfirmModal
        open={askSendAll}
        title={t('stmt.sendAll', { v0: unsent.length })}
        message={t('stmt.sendAllQ', { v0: unsent.length })}
        confirmLabel={t('stmt.sendNow')}
        busy={busy}
        onConfirm={() => void sendAll()}
        onClose={() => setAskSendAll(false)}
      />
      <ConfirmModal
        open={askCancel}
        title={t('stmt.cancel')}
        message={t('stmt.cancelQ')}
        confirmLabel={t('stmt.cancel')}
        danger
        busy={busy}
        onConfirm={() => void cancel()}
        onClose={() => setAskCancel(false)}
      />
    </ListPage>
  );
}
