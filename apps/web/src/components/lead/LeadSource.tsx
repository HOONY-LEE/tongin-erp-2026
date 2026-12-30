import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { codeLabel, RECEIPT_SOURCES } from '../../lib/leadCodes';
import { useAuth } from '../../auth/AuthContext';
import { Badge, Button, Modal, Select, useToast } from '../ui';
import styles from './LeadCancel.module.css';

/** 접수경로 이름 — 옛 CS에서 온 접수는 원래 경로 이름을 뒤에 붙인다(제휴사 · 신한카드) */
export const sourceText = (source?: string | null, legacyPath?: string | null) => {
  if (!source) return legacyPath || '-';
  const label = codeLabel(RECEIPT_SOURCES, source);
  const name = (legacyPath ?? '').replace(/^[[(]?(전속|제휴)[\])/]?\s*/, '').trim();
  return !name || name.replace(/\s/g, '') === label.replace(/\s/g, '')
    ? label
    : `${label} · ${name}`;
};

interface SourceInfo {
  source: string | null;
  legacyPath: string | null;
  log: {
    id: string;
    at: string;
    from: string | null;
    fromLegacy: string | null;
    to: string;
    byName: string | null;
  }[];
}

export interface SourceTarget {
  id: string;
  customerName?: string | null;
}

/** 접수경로 수정 창 — 고객관리부만. 아래에 이 접수의 경로를 고친 기록을 같이 보여 준다 */
export function LeadSourceModal({
  target,
  onClose,
  onDone,
}: {
  target: SourceTarget | null;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [info, setInfo] = useState<SourceInfo | null>(null);
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const id = target?.id;
  useEffect(() => {
    setInfo(null);
    setNext('');
    if (!id) return;
    let live = true;
    api<SourceInfo>(`/leads/${id}/source`)
      .then((r) => live && setInfo(r))
      .catch(
        (e) =>
          live &&
          toast({
            type: 'error',
            title: e instanceof ApiError ? e.message : t('common.loadFailed'),
          }),
      );
    return () => {
      live = false;
    };
  }, [id, toast, t]);

  const save = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await api(`/leads/${id}/source`, { method: 'POST', body: JSON.stringify({ source: next }) });
      toast({ type: 'success', title: t('leads.srcEdit.saved') });
      onClose();
      await onDone();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!target}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t('leads.srcEdit.title')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!info || !next || next === info.source}
            onClick={save}
          >
            {t('leads.srcEdit.save')}
          </Button>
        </>
      }
    >
      <p className={styles.ask}>
        {t('leads.srcEdit.ask', { v0: target?.customerName || t('leads.customerFallback') })}
      </p>
      <dl className={styles.info}>
        <div>
          <dt>{t('leads.srcEdit.now')}</dt>
          <dd>{info ? sourceText(info.source, info.legacyPath) : '…'}</dd>
        </div>
      </dl>
      <div className={styles.field}>
        <span>{t('leads.srcEdit.to')}</span>
        <Select
          aria-label={t('leads.srcEdit.to')}
          value={next}
          onValueChange={setNext}
          placeholder={t('leads.srcEdit.pick')}
          options={RECEIPT_SOURCES.filter((o) => o.value !== info?.source)}
        />
      </div>
      <p className={styles.note}>{t('leads.srcEdit.note')}</p>
      {!!info?.log.length && (
        <div className={styles.srcLog}>
          <b>{t('leads.srcEdit.past')}</b>
          {info.log.map((x) => (
            <div key={x.id}>
              <span>
                {sourceText(x.from, x.fromLegacy)} → {sourceText(x.to)}
              </span>
              <small>
                {x.byName ?? '-'} · {fmtDateTime(x.at)}
              </small>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/** 접수 상세 머리의 접수경로 — 고칠 수 있는 직원은 눌러서 바꾼다 */
export function LeadSourceTag({ leadId, customerName }: { leadId: string; customerName?: string }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [info, setInfo] = useState<SourceInfo | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(
    () =>
      api<SourceInfo>(`/leads/${leadId}/source`)
        .then(setInfo)
        .catch(() => setInfo(null)),
    [leadId],
  );
  useEffect(() => {
    void load();
  }, [load]);
  if (!info) return null;
  const tag = (
    <Badge variant="outline" color="neutral">
      {t('leads.col.source')} {sourceText(info.source, info.legacyPath)}
      {can('LEAD.SOURCE') && <Pencil size={11} aria-hidden style={{ marginLeft: 4 }} />}
    </Badge>
  );
  if (!can('LEAD.SOURCE')) return tag;
  return (
    <>
      <button
        type="button"
        className={styles.dupBtn}
        title={t('leads.srcEdit.edit')}
        onClick={() => setOpen(true)}
      >
        {tag}
      </button>
      <LeadSourceModal
        target={open ? { id: leadId, customerName } : null}
        onClose={() => setOpen(false)}
        onDone={load}
      />
    </>
  );
}
