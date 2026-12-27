import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Plus, Printer, Settings2, X } from 'lucide-react';
import { Badge, Button, Input, Modal, Switch, useToast } from '@sunghoon_lee/akron-ui';
import { Select } from '../components/ui/Select';
import type {
  MoveTier,
  SettlementSettingData,
  StatementLine,
  StatementSummary,
} from '@tongin/shared';
import {
  ConfirmModal,
  DataTable,
  DatePicker,
  ListPage,
  SegmentedControl,
  StatusBadge,
  type Column,
  type Row,
  type StatusMap,
} from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { api, ApiError } from '../lib/api';
import { usePageHub } from '../lib/pageHub';
import { fmtDateTime } from '../lib/dateFormat';
import styles from './branchStatements.module.css';

const won = (v: number) => v.toLocaleString();
const today = () => new Date().toLocaleDateString('sv-SE');
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface StatementRow {
  id: string;
  statementNo: string;
  orgUnitId: string;
  orgUnitName: string;
  cutoff: string;
  status: 'ISSUED' | 'PAID' | 'CANCELED';
  tossCount: number;
  tossFee: number;
  moveCount: number;
  moveFee: number;
  depositOffset: number;
  total: number;
  memo: string | null;
  issuedAt: string;
  paidAt: string | null;
}
interface StatementDetail extends StatementRow {
  orgUnitAddr: string | null;
  ownerName: string | null;
  bizNo: string | null;
  issuedByName: string | null;
  lines: StatementLine[];
}
interface Preview {
  cutoff: string;
  summary: StatementSummary;
  lines: StatementLine[];
}

/** 정산서 줄 표(미리 보기·상세 같이) */
function LinesTable({ lines }: { lines: StatementLine[] }) {
  const { t } = useTranslation();
  const sum = (k: 'fee' | 'deposit' | 'amount') => lines.reduce((s, l) => s + l[k], 0);
  return (
    <div className={styles.linesWrap}>
      <table className={styles.lines}>
        <thead>
          <tr>
            <th>{t('stmt.kind')}</th>
            <th>{t('stmt.leadNo')}</th>
            <th>{t('stmt.customer')}</th>
            <th>{t('stmt.region')}</th>
            <th>{t('stmt.date')}</th>
            <th className={styles.num}>{t('stmt.base')}</th>
            <th className={styles.num}>{t('stmt.fee')}</th>
            <th className={styles.num}>{t('stmt.deposit')}</th>
            <th className={styles.num}>{t('stmt.amount')}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={`${l.kind}:${l.leadId}`}>
              <td>{t(`stmt.${l.kind}`)}</td>
              <td className="id-mono">{l.leadNo}</td>
              <td>{l.customerName}</td>
              <td>{l.region}</td>
              <td>{l.date ?? '-'}</td>
              <td className={styles.num}>
                {l.base != null
                  ? `${won(l.base)} × ${Math.round((l.rate ?? 0) * 1000) / 10}%`
                  : '-'}
                {l.unitPrice != null && (
                  <small className={styles.sub}>
                    {t('stmt.unitPriceOf', { v0: won(l.unitPrice) })}
                  </small>
                )}
              </td>
              <td className={styles.num}>{won(l.fee)}</td>
              <td className={styles.num}>{l.deposit ? `−${won(l.deposit)}` : '-'}</td>
              <td className={`${styles.num} ${l.amount < 0 ? styles.neg : ''}`}>{won(l.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>{t('stmt.sum')}</td>
            <td className={styles.num}>{won(sum('fee'))}</td>
            <td className={styles.num}>{sum('deposit') ? `−${won(sum('deposit'))}` : '-'}</td>
            <td className={`${styles.num} ${sum('amount') < 0 ? styles.neg : ''}`}>
              {won(sum('amount'))}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** 정산서 인쇄 — 새 창에 문서를 그려 인쇄 창을 띄운다 */
function printStatement(d: StatementDetail, t: TFunction) {
  const w = window.open('', '_blank', 'noopener=no,width=900,height=1000');
  if (!w) return;
  const rows = d.lines
    .map(
      (l) =>
        `<tr><td>${esc(t(`stmt.${l.kind}`))}</td><td>${esc(l.leadNo)}</td><td>${esc(
          l.customerName,
        )}</td><td>${esc(l.region)}</td><td>${esc(l.date ?? '-')}</td><td class="n">${
          l.base != null ? `${won(l.base)} × ${Math.round((l.rate ?? 0) * 1000) / 10}%` : '-'
        }</td><td class="n">${won(l.fee)}</td><td class="n">${
          l.deposit ? `−${won(l.deposit)}` : '-'
        }</td><td class="n">${won(l.amount)}</td></tr>`,
    )
    .join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(
    d.statementNo,
  )}</title><style>
  body{font-family:Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;color:#1f1f1f;margin:32px;font-size:12px}
  h1{font-size:22px;margin:0 0 4px}.sub{color:#666;margin-bottom:20px}
  .meta{display:grid;grid-template-columns:110px 1fr 110px 1fr;gap:6px 12px;margin-bottom:18px}
  .meta b{color:#666;font-weight:500}
  .sum{display:flex;gap:24px;padding:12px 14px;background:#f5f4f1;border-radius:8px;margin-bottom:16px}
  .sum div{display:flex;flex-direction:column;gap:2px}.sum span{color:#666;font-size:11px}.sum strong{font-size:15px}
  table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #e3e1dc;padding:6px 5px;text-align:left}
  th{background:#f3f2ef;color:#555;font-weight:600}.n{text-align:right;white-space:nowrap}
  .foot{margin-top:20px}.memo{margin-top:10px;color:#444;white-space:pre-wrap}
  </style></head><body>
  <h1>${esc(t('stmt.docTitle'))}</h1><div class="sub">${esc(d.statementNo)}</div>
  <div class="meta"><b>${esc(t('stmt.docTo'))}</b><span>${esc(d.orgUnitName)}</span>
  <b>${esc(t('stmt.docOwner'))}</b><span>${esc(d.ownerName ?? '-')}</span>
  <b>${esc(t('stmt.docBizNo'))}</b><span>${esc(d.bizNo ?? '-')}</span>
  <b>${esc(t('stmt.docPeriod'))}</b><span>${esc(d.cutoff)}</span>
  <b>${esc(t('stmt.docIssued'))}</b><span>${esc(fmtDateTime(d.issuedAt))}</span>
  <b>${esc(t('stmt.docBy'))}</b><span>${esc(d.issuedByName ?? '-')}</span></div>
  <div class="sum"><div><span>${esc(t('stmt.tossFee'))} (${d.tossCount})</span><strong>${won(
    d.tossFee,
  )}</strong></div><div><span>${esc(t('stmt.moveFee'))} (${d.moveCount})</span><strong>${won(
    d.moveFee,
  )}</strong></div><div><span>${esc(t('stmt.depositOffset'))}</span><strong>−${won(
    d.depositOffset,
  )}</strong></div><div><span>${esc(t('stmt.total'))}</span><strong>${won(d.total)}</strong></div></div>
  <table><thead><tr><th>${esc(t('stmt.kind'))}</th><th>${esc(t('stmt.leadNo'))}</th><th>${esc(
    t('stmt.customer'),
  )}</th><th>${esc(t('stmt.region'))}</th><th>${esc(t('stmt.date'))}</th><th class="n">${esc(
    t('stmt.base'),
  )}</th><th class="n">${esc(t('stmt.fee'))}</th><th class="n">${esc(
    t('stmt.deposit'),
  )}</th><th class="n">${esc(t('stmt.amount'))}</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="foot">${esc(d.total < 0 ? t('stmt.docRefund') : t('stmt.docPay'))}</div>
  ${d.memo ? `<div class="memo">${esc(d.memo)}</div>` : ''}
  <div class="foot"><b>${esc(t('stmt.docFrom'))}</b></div>
  <script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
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
 * 가맹점 관리 > 정산 — 지점마다 쌓인 토스수수료·이사수수료를 자동으로 모아 정산서를 발행한다.
 * 미정산: 기준일까지 쌓였고 아직 정산서에 안 들어간 것 · 정산서: 발행한 것(입금 완료·취소).
 */
export default function BranchStatements() {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const hub = usePageHub();
  const canIssue = can('SETTLEMENT.CREATE');
  const canUpdate = can('SETTLEMENT.UPDATE');
  const canSetting = can('SETTLEMENT.SETTING');
  const [view, setView] = useState<'pending' | 'issued'>(canIssue ? 'pending' : 'issued');
  const [cutoff, setCutoff] = useState(today);
  const [pending, setPending] = useState<StatementSummary[]>([]);
  const [statements, setStatements] = useState<StatementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [memo, setMemo] = useState('');
  const [detail, setDetail] = useState<StatementDetail | null>(null);
  const [setting, setSetting] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const [askCancel, setAskCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (view === 'pending')
        setPending(await api<StatementSummary[]>(`/settlements/pending?cutoff=${cutoff}`));
      else setStatements(await api<StatementRow[]>('/settlements/statements'));
      setUpdatedAt(new Date());
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.loadFailed') });
    } finally {
      setLoading(false);
    }
  }, [view, cutoff, t, toast]);
  useEffect(() => {
    void load();
  }, [load]);

  const openPreview = async (orgUnitId: string) => {
    try {
      setMemo('');
      setPreview(await api<Preview>(`/settlements/pending/${orgUnitId}?cutoff=${cutoff}`));
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.loadFailed') });
    }
  };
  const openDetail = async (id: string) => {
    try {
      setDetail(await api<StatementDetail>(`/settlements/statements/${id}`));
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.loadFailed') });
    }
  };
  const issue = async (orgUnitIds?: string[]) => {
    setBusy(true);
    try {
      const r = await api<{ issued: { id: string }[] }>('/settlements/statements', {
        method: 'POST',
        body: JSON.stringify({ cutoff, orgUnitIds, memo: orgUnitIds ? memo : undefined }),
      });
      toast({ type: 'success', title: t('stmt.issuedN', { v0: r.issued.length }) });
      setPreview(null);
      setAskAll(false);
      await load();
      if (r.issued.length === 1) await openDetail(r.issued[0].id);
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.issueFailed') });
    } finally {
      setBusy(false);
    }
  };
  const act = async (path: 'paid' | 'unpaid' | 'cancel') => {
    if (!detail) return;
    setBusy(true);
    try {
      setDetail(
        await api<StatementDetail>(`/settlements/statements/${detail.id}/${path}`, {
          method: 'POST',
        }),
      );
      setAskCancel(false);
      toast({ type: 'success', title: t('stmt.changed') });
      await load();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('stmt.changeFailed') });
    } finally {
      setBusy(false);
    }
  };

  const STATUS: StatusMap = {
    ISSUED: { label: t('stmt.st.ISSUED'), color: 'info' },
    PAID: { label: t('stmt.st.PAID'), color: 'success' },
    CANCELED: { label: t('stmt.st.CANCELED'), color: 'neutral' },
  };
  const money = (v: number) => <span className={v < 0 ? styles.neg : undefined}>{won(v)}</span>;

  const pendingCols: Column[] = [
    { title: t('stmt.branch'), dataIndex: 'orgUnitName', flex: 1, minWidth: 110 },
    {
      title: t('stmt.tossCount'),
      dataIndex: 'tossCount',
      numeric: true,
      width: 70,
      render: (r) => t('stmt.countN', { v0: Number(r.tossCount) }),
    },
    {
      title: t('stmt.tossFee'),
      dataIndex: 'tossFee',
      numeric: true,
      width: 110,
      render: (r) => won(r.tossFee as number),
    },
    {
      title: t('stmt.moveCount'),
      dataIndex: 'moveCount',
      numeric: true,
      width: 70,
      render: (r) => t('stmt.countN', { v0: Number(r.moveCount) }),
    },
    {
      title: t('stmt.moveFee'),
      dataIndex: 'moveFee',
      numeric: true,
      width: 110,
      render: (r) => won(r.moveFee as number),
    },
    {
      title: t('stmt.depositOffset'),
      dataIndex: 'depositOffset',
      numeric: true,
      width: 110,
      render: (r) => ((r.depositOffset as number) ? `−${won(r.depositOffset as number)}` : '-'),
    },
    {
      title: t('stmt.total'),
      dataIndex: 'total',
      numeric: true,
      width: 110,
      render: (r) => <b>{money(r.total as number)}</b>,
    },
    ...(canIssue
      ? [
          {
            title: '',
            dataIndex: 'orgUnitId',
            width: 130,
            mask: false,
            exportValue: () => null,
            render: (r: Row) => (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  void openPreview(r.orgUnitId as string);
                }}
              >
                {t('stmt.make')}
              </Button>
            ),
          } as Column,
        ]
      : []),
  ];
  const issuedCols: Column[] = [
    {
      title: t('stmt.no'),
      dataIndex: 'statementNo',
      render: (r) => <span className="id-mono">{r.statementNo as string}</span>,
    },
    { title: t('stmt.branch'), dataIndex: 'orgUnitName', flex: 1, minWidth: 140 },
    { title: t('stmt.cutoff'), dataIndex: 'cutoff' },
    {
      title: t('stmt.tossFee'),
      dataIndex: 'tossFee',
      numeric: true,
      render: (r) => won(r.tossFee as number),
    },
    {
      title: t('stmt.moveFee'),
      dataIndex: 'moveFee',
      numeric: true,
      render: (r) => won((r.moveFee as number) - (r.depositOffset as number)),
    },
    {
      title: t('stmt.total'),
      dataIndex: 'total',
      numeric: true,
      render: (r) => <b>{money(r.total as number)}</b>,
    },
    {
      title: t('stmt.status'),
      dataIndex: 'status',
      render: (r) => <StatusBadge value={r.status as string} map={STATUS} />,
      exportValue: (r) => STATUS[r.status as string]?.label ?? String(r.status),
    },
    {
      title: t('stmt.issuedAt'),
      dataIndex: 'issuedAt',
      render: (r) => fmtDateTime(r.issuedAt as string),
    },
  ];

  return (
    <ListPage
      fit
      title={hub?.title ?? t('fmgmt.settlement')}
      footer={hub?.tabs}
      onRefresh={load}
      updatedAt={updatedAt}
    >
      <p className={styles.help}>{t('stmt.help')}</p>
      <DataTable
        key={view}
        fit
        tabs={
          canIssue ? (
            <SegmentedControl
              value={view}
              onChange={(v) => setView(v as 'pending' | 'issued')}
              options={[
                { value: 'pending', label: t('stmt.pending') },
                { value: 'issued', label: t('stmt.issued') },
              ]}
            />
          ) : undefined
        }
        filters={
          view === 'pending' ? (
            <span className={styles.cutoff} title={t('stmt.cutoffTip')}>
              <span>{t('stmt.cutoff')}</span>
              <DatePicker value={cutoff} max={today()} onChange={(v) => v && setCutoff(v)} />
            </span>
          ) : undefined
        }
        columns={view === 'pending' ? pendingCols : issuedCols}
        rows={(view === 'pending' ? pending : statements) as unknown as Row[]}
        loading={loading}
        onRowClick={(r) =>
          view === 'pending'
            ? canIssue && void openPreview(r.orgUnitId as string)
            : void openDetail(r.id as string)
        }
        toolbarActions={
          canIssue ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setSetting(true)}>
                <Settings2 size={14} />
                {t('stmt.settings')}
              </Button>
              {view === 'pending' && pending.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => setAskAll(true)}>
                  <Plus size={14} />
                  {t('stmt.makeAll', { v0: pending.length })}
                </Button>
              )}
            </>
          ) : undefined
        }
        exportable
        exportFileName={view === 'pending' ? t('stmt.pending') : t('stmt.issued')}
      />

      {preview && (
        <Modal
          open
          size="lg"
          onOpenChange={(o) => !o && setPreview(null)}
          title={t('stmt.previewTitle', { v0: preview.summary.orgUnitName })}
          description={t('stmt.previewDesc', { v0: preview.cutoff })}
          footer={
            <>
              <Button variant="ghost" onClick={() => setPreview(null)}>
                {t('stmt.close')}
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={!preview.lines.length}
                onClick={() => void issue([preview.summary.orgUnitId])}
              >
                {t('stmt.issue')}
              </Button>
            </>
          }
        >
          <Summary s={preview.summary} />
          <LinesTable lines={preview.lines} />
          {preview.summary.total < 0 && <p className={styles.note}>{t('stmt.negative')}</p>}
          <label className={styles.memo}>
            <span>{t('stmt.memo')}</span>
            <Input value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} />
          </label>
        </Modal>
      )}

      {detail && (
        <Modal
          open
          size="lg"
          onOpenChange={(o) => !o && setDetail(null)}
          title={`${detail.statementNo} · ${detail.orgUnitName}`}
          description={`${t('stmt.cutoff')} ${detail.cutoff} · ${t('stmt.issuedAt')} ${fmtDateTime(
            detail.issuedAt,
          )}${detail.issuedByName ? ` · ${detail.issuedByName}` : ''}`}
          footer={
            <>
              {canUpdate && detail.status === 'ISSUED' && (
                <Button variant="ghost" onClick={() => setAskCancel(true)}>
                  {t('stmt.cancel')}
                </Button>
              )}
              {canUpdate && detail.status === 'PAID' && (
                <Button variant="ghost" loading={busy} onClick={() => void act('unpaid')}>
                  {t('stmt.unmarkPaid')}
                </Button>
              )}
              <Button variant="secondary" onClick={() => printStatement(detail, t)}>
                <Printer size={14} />
                {t('stmt.print')}
              </Button>
              {canUpdate && detail.status === 'ISSUED' && (
                <Button variant="primary" loading={busy} onClick={() => void act('paid')}>
                  {t('stmt.markPaid')}
                </Button>
              )}
            </>
          }
        >
          <div className={styles.detailHead}>
            <StatusBadge value={detail.status} map={STATUS} />
            {detail.paidAt && (
              <Badge variant="subtle" color="success">
                {fmtDateTime(detail.paidAt)}
              </Badge>
            )}
          </div>
          <Summary s={detail} />
          <LinesTable lines={detail.lines} />
          {detail.total < 0 && <p className={styles.note}>{t('stmt.negative')}</p>}
          {detail.memo && <p className={styles.memoText}>{detail.memo}</p>}
        </Modal>
      )}

      {setting && <SettingModal readOnly={!canSetting} onClose={() => setSetting(false)} />}
      <ConfirmModal
        open={askAll}
        title={t('stmt.makeAll', { v0: pending.length })}
        message={t('stmt.issueAllQ', { v0: pending.length })}
        confirmLabel={t('stmt.issue')}
        busy={busy}
        onConfirm={() => void issue()}
        onClose={() => setAskAll(false)}
      />
      <ConfirmModal
        open={askCancel}
        title={t('stmt.cancel')}
        message={t('stmt.cancelQ')}
        confirmLabel={t('stmt.cancel')}
        danger
        busy={busy}
        onConfirm={() => void act('cancel')}
        onClose={() => setAskCancel(false)}
      />
    </ListPage>
  );
}

/** 합계 칸(토스수수료·이사수수료·계약금 차감·청구액) */
function Summary({ s }: { s: Omit<StatementSummary, 'orgUnitId' | 'orgUnitName'> }) {
  const { t } = useTranslation();
  return (
    <div className={styles.summary}>
      <div>
        <span>
          {t('stmt.tossFee')} · {t('stmt.countN', { v0: s.tossCount })}
        </span>
        <strong>{won(s.tossFee)}</strong>
      </div>
      <div>
        <span>
          {t('stmt.moveFee')} · {t('stmt.countN', { v0: s.moveCount })}
        </span>
        <strong>{won(s.moveFee)}</strong>
      </div>
      <div>
        <span>{t('stmt.depositOffset')}</span>
        <strong>{s.depositOffset ? `−${won(s.depositOffset)}` : '0'}</strong>
      </div>
      <div className={styles.totalBox}>
        <span>{t('stmt.total')}</span>
        <strong className={s.total < 0 ? styles.neg : undefined}>{won(s.total)}</strong>
      </div>
    </div>
  );
}
