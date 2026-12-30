import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer, Send, Trash2 } from 'lucide-react';
import { Button, Input, Modal, useToast } from '@sunghoon_lee/akron-ui';
import { LEDGER_CATEGORIES, type LedgerCategory, type StatementDoc } from '@tongin/shared';
import { useAuth } from '../../auth/AuthContext';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { statementHtml, statementTitle } from '../../lib/statementSheet';
import { Checkbox, ConfirmModal, DatePicker } from '../ui';
import { Select } from '../ui/Select';
import styles from '../../pages/branchStatements.module.css';

const won = (v: number) => v.toLocaleString();
const today = () => new Date().toLocaleDateString('sv-SE');
const dayBefore = (d: string) =>
  new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

interface SendPreview {
  to: string | null;
  message: string;
  problems: string[];
}

/** 볼 정산서 — id가 있으면 발행한 것, 없으면 그 달(기간을 정했으면 from부터)의 미리 보기 */
export interface StatementTarget {
  orgUnitId: string;
  id: string | null;
  month: string;
  until: string;
  from?: string;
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
    today() >= doc.from && today() <= doc.until ? today() : doc.from,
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
        <DatePicker value={date} min={doc.from} max={end} onChange={(v) => v && setDate(v)} />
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

/** 정산서 한 장 — 미리 보기·발행, 인쇄, 지점에 보내기, 취소 */
export function StatementModal({
  target,
  onClose,
  onChanged,
}: {
  target: StatementTarget;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const canIssue = can('SETTLEMENT.CREATE');
  const canUpdate = can('SETTLEMENT.UPDATE');
  const [doc, setDoc] = useState<StatementDoc | null>(null);
  const [memo, setMemo] = useState('');
  const [skipEarlier, setSkipEarlier] = useState(false);
  const [sendMsg, setSendMsg] = useState<SendPreview | null>(null);
  const [askCancel, setAskCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const { orgUnitId, month, until, from } = target;
  const started = month <= today().slice(0, 7);

  const fail = useCallback(
    (
      e: unknown,
      key: 'stmt.loadFailed' | 'stmt.issueFailed' | 'stmt.changeFailed' | 'stmt.sendFailed',
    ) => toast({ type: 'error', title: e instanceof ApiError ? e.message : t(key) }),
    [t, toast],
  );
  const load = useCallback(
    async (id: string | null) => {
      const q = new URLSearchParams({ month, until });
      if (from) q.set('from', from);
      if (from && skipEarlier) q.set('skipEarlier', '1');
      setDoc(
        await api<StatementDoc>(
          id
            ? `/settlements/statements/${id}`
            : `/settlements/statement-month/${orgUnitId}?${q.toString()}`,
        ),
      );
    },
    [orgUnitId, month, until, from, skipEarlier],
  );
  // 닫는 함수가 바뀌어도 다시 불러오지 않게
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    load(target.id).catch((e: unknown) => {
      fail(e, 'stmt.loadFailed');
      close.current();
    });
  }, [load, target.id, fail]);

  const issue = async () => {
    setBusy(true);
    try {
      const r = await api<{ issued: { id: string }[] }>('/settlements/statements', {
        method: 'POST',
        body: JSON.stringify({
          month,
          until,
          from,
          skipEarlier: from ? skipEarlier : undefined,
          orgUnitIds: [orgUnitId],
          memo,
        }),
      });
      toast({ type: 'success', title: t('stmt.issuedN', { v0: r.issued.length }) });
      onChanged();
      await load(r.issued[0].id);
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
      toast({ type: 'success', title: t('stmt.changed') });
      onChanged();
      onClose();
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
      await load(doc.id);
      onChanged();
    } catch (e) {
      fail(e, 'stmt.sendFailed');
    } finally {
      setBusy(false);
    }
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

  return (
    <>
      {doc && (
        <Modal
          open
          size="lg"
          onOpenChange={(o) => !o && onClose()}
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
              <Button variant="ghost" onClick={onClose}>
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
                  onClick={() => void issue()}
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
            {!doc.id && doc.gapFrom && (
              <p className={styles.warn}>
                {t('stmt.gapWarn', { v0: doc.gapFrom, v1: dayBefore(doc.from) })}
              </p>
            )}
            {!doc.id && !!doc.earlier && (
              <div className={styles.warn}>
                {t('stmt.earlierWarn', { v0: doc.from, v1: doc.earlier })}
                {target.from && (
                  <Checkbox
                    checked={skipEarlier}
                    onCheckedChange={(v) => setSkipEarlier(v === true)}
                    label={t('stmt.skipEarlier')}
                  />
                )}
              </div>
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
                    await load(null);
                    onChanged();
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
        open={askCancel}
        title={t('stmt.cancel')}
        message={t('stmt.cancelQ')}
        confirmLabel={t('stmt.cancel')}
        danger
        busy={busy}
        onConfirm={() => void cancel()}
        onClose={() => setAskCancel(false)}
      />
    </>
  );
}
