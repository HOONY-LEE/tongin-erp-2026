import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, FileText, Image as ImageIcon, X } from 'lucide-react';
import { api, ApiError } from '@web/lib/api';
import { fmtDateTime } from '@web/lib/dateFormat';
import { formatPhone } from '@web/lib/phone';
import { EstimateFiles } from '@web/components/estimate/EstimateFiles';
import { UnitField } from '@web/components/estimate/parts';
import {
  CONTRACT_NOTICES,
  MOVING_TERMS,
  MOVING_TERMS_TITLE,
} from '@web/components/estimate/contractTerms';
import { SignaturePad } from '@web/components/estimate/SignaturePad';
import type { EstimateDetailData } from '@web/components/estimate/types';
import { tDyn } from '@web/i18n';
import { DocPreview } from './DocPreview';
import { Checkbox, ConfirmModal, DatePicker, useToast } from './ui';
import p from './docPreview.module.css';
import s from './planner.module.css';

interface Signature {
  signature: string;
  signerName: string;
  agree: boolean;
}
/** 받은 서명 — 문서에 들어 있는 것이나 방금 받은 것 */
interface Had {
  image: string;
  text: string;
}
interface Sms {
  ok: boolean;
  reason: string | null;
}

const esc = (x: string) =>
  x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 아직 올리지 않은 서명을 계약서 그림에 넣어 보여 준다 */
function putSignature(html: string, sig: Signature | null): string {
  if (!sig) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cell = doc.querySelector('[data-sign]');
  if (!cell) return html;
  cell.querySelectorAll('img').forEach((x) => x.remove());
  const text = cell.querySelector('[data-sign-text]');
  const img = doc.createElement('img');
  img.src = sig.signature;
  img.alt = '서명';
  const name = cell.querySelector('.sign-n b');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  if (name) name.innerHTML = esc(sig.signerName);
  if (text) text.innerHTML = `${name ? '' : `${esc(sig.signerName)} · `}전자서명 ${today}`;
  (name?.parentElement ?? text)?.before(img);
  const box = doc.querySelector('[data-sign-box]');
  if (box) {
    box.classList.add('on');
    box.textContent = '✓';
  }
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

/** 문서에 이미 들어 있는 서명 */
function signatureIn(html: string): Had | null {
  const cell = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-sign]');
  const src = cell?.querySelector('img')?.getAttribute('src');
  if (!src) return null;
  const name = cell?.querySelector('.sign-n b')?.textContent;
  const text = cell?.querySelector('[data-sign-text]')?.textContent ?? '';
  return { image: src, text: [name, text].filter(Boolean).join(' · ') };
}

/** 약관 글 — 상자 안에서 위아래로 넘겨 읽는다 */
function Terms() {
  const { t } = useTranslation();
  return (
    <div className={p.terms} role="region" aria-label={t('plan.ct.terms')} tabIndex={0}>
      {CONTRACT_NOTICES.map((x) => (
        <section key={x.title}>
          <h4>{x.title}</h4>
          <p>{x.body}</p>
        </section>
      ))}
      <h3>{MOVING_TERMS_TITLE}</h3>
      {MOVING_TERMS.map((x, i) =>
        x.kind === 'chapter' ? (
          <h3 key={i}>{x.text}</h3>
        ) : x.kind === 'article' ? (
          <h4 key={i}>{x.text}</h4>
        ) : (
          <p key={i} data-sub={x.kind === 'sub' || undefined}>
            {x.text}
          </p>
        ),
      )}
    </div>
  );
}

/** 고객 서명 화면 — 약관에 동의하고 서명한다. 받은 서명이 있으면 먼저 보여 주고, 원하면 다시 받는다 */
function SignPage({
  name,
  had,
  canSign,
  onClose,
  onDone,
}: {
  /** 서명하는 사람 — 접수의 고객명을 그대로 쓴다 */
  name: string;
  had: Had | null;
  canSign: boolean;
  onClose: () => void;
  onDone: (sig: Signature) => void;
}) {
  const { t } = useTranslation();
  const [again, setAgain] = useState(!had);
  const [agree, setAgree] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  return (
    <section
      className={p.signPage}
      role="dialog"
      aria-modal="true"
      aria-label={t('plan.ct.signTitle')}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <header className={p.bar}>
        <button
          type="button"
          className={p.round}
          onClick={onClose}
          aria-label={t('plan.back')}
          autoFocus
        >
          <ChevronLeft size={24} />
        </button>
        <h2>{t('plan.ct.signTitle')}</h2>
      </header>
      <div className={p.signBody}>
        {had && !again && (
          <figure className={p.had}>
            <b>{t('plan.ct.nowSign')}</b>
            <img src={had.image} alt={t('plan.ct.nowSign')} />
            <span>{had.text}</span>
          </figure>
        )}
        {again && (
          <>
            <Checkbox
              checked={agree}
              onCheckedChange={(v) => setAgree(v === true)}
              label={t('sign.agree')}
            />
            <Terms />
            <SignaturePad onChange={setSignature} />
            <p className={p.notice}>{t('sign.depositNotice')}</p>
          </>
        )}
      </div>
      {canSign && (
        <footer className={p.signFoot}>
          {again ? (
            <>
              {had && (
                <button type="button" className={s.btn} onClick={() => setAgain(false)}>
                  {t('plan.ct.keep')}
                </button>
              )}
              <button
                type="button"
                className={`${s.btn} ${s.btnPrimary}`}
                disabled={!signature || !agree}
                onClick={() => signature && onDone({ signature, signerName: name, agree: true })}
              >
                {t('plan.ct.signDone')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              onClick={() => setAgain(true)}
            >
              {t('plan.ct.again')}
            </button>
          )}
        </footer>
      )}
    </section>
  );
}

/** 아래에서 올라오는 창 틀 */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={s.overlay}
      onClick={onClose}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>{title}</h2>
          <button
            type="button"
            className={s.iconBtn}
            onClick={onClose}
            aria-label={t('plan.close')}
            autoFocus
          >
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 업로드 — 문자 받을 사람 고르기(둘 다 안 고르면 CS에만 올라간다) */
function UploadSheet({
  estimateId,
  signature,
  signed,
  onClose,
  onUploaded,
}: {
  estimateId: string;
  signature: Signature | null;
  signed: boolean;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [info, setInfo] = useState<{
    to: string | null;
    planner: { name: string; phone: string | null } | null;
    uploadProblems: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState(false);
  const [planner, setPlanner] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api<NonNullable<typeof info>>(`/estimates/${estimateId}/send`).then(
      (x) => alive && setInfo(x),
      (e: unknown) => alive && setError(e instanceof ApiError ? e.message : t('plan.ct.failed')),
    );
    return () => {
      alive = false;
    };
  }, [estimateId, t]);

  const upload = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ customer: Sms | null; planner: Sms | null }>(
        `/estimates/${estimateId}/upload`,
        {
          method: 'POST',
          body: JSON.stringify({
            signature: signature ?? undefined,
            notifyCustomer: customer,
            notifyPlanner: planner,
          }),
        },
      );
      const failed = [
        { who: t('plan.ct.customer'), r: r.customer },
        { who: t('plan.ct.planner'), r: r.planner },
      ].filter((x) => x.r && !x.r.ok);
      if (failed.length)
        for (const x of failed)
          toast({
            type: 'warning',
            title: t('plan.ct.smsFailed', { who: x.who, why: x.r?.reason ?? '-' }),
          });
      else toast({ type: 'success', title: t('plan.ct.done') });
      onUploaded();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('plan.ct.failed'));
      setBusy(false);
    }
  };

  const problems = info?.uploadProblems ?? [];
  const row = (
    label: string,
    checked: boolean,
    set: (v: boolean) => void,
    who: string | null,
    phone: string | null | undefined,
    none: string,
  ) => (
    <div className={s.smsRow}>
      <Checkbox
        checked={checked}
        disabled={!info || !phone}
        onCheckedChange={(v) => set(v === true)}
        label={label}
      />
      {info && (
        <span className={s.muted}>
          {phone ? [who, formatPhone(phone)].filter(Boolean).join(' · ') : none}
        </span>
      )}
    </div>
  );
  return (
    <Sheet title={t('plan.ct.upTitle')} onClose={() => !busy && onClose()}>
      <div className={s.muted}>{t('plan.ct.upDesc')}</div>
      <div>
        {row(
          t('plan.ct.toCustomer'),
          customer,
          setCustomer,
          null,
          info?.to,
          t('plan.ct.noCustomer'),
        )}
        {row(
          t('plan.ct.toPlanner'),
          planner,
          setPlanner,
          info?.planner?.name ?? null,
          info?.planner?.phone,
          t('plan.ct.noPlanner'),
        )}
      </div>
      {!signed && <div className={s.muted}>{t('plan.ct.unsigned')}</div>}
      {(error || problems.length > 0) && (
        <div className={s.offline} role="alert">
          {error ?? problems.join(' / ')}
        </div>
      )}
      <div className={s.sheetFoot}>
        <button
          type="button"
          className={`${s.btn} ${s.btnPrimary}`}
          disabled={busy || !info || problems.length > 0}
          onClick={() => void upload()}
        >
          {t('plan.ct.go')}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * 계약서 만들기 — 계약서를 화면 가득 보여 주고, 서명 칸을 눌러 그 자리에서 고객 서명을 받아 올린다.
 * 받은 서명은 '계약서 업로드'를 눌러야 저장된다(그 전에 닫으면 묻는다).
 */
export function ContractMaker({
  data,
  customerName,
  canEdit,
  onClose,
  onUploaded,
}: {
  data: EstimateDetailData;
  customerName: string;
  canEdit: boolean;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState<Had | null>(null);
  const [sig, setSig] = useState<Signature | null>(null);
  const [open, setOpen] = useState<'sign' | 'upload' | 'drop' | null>(null);
  const transform = useCallback((h: string) => putSignature(h, sig), [sig]);
  const had = useMemo<Had | null>(
    () => (sig ? { image: sig.signature, text: sig.signerName } : saved),
    [sig, saved],
  );
  const signed = !!had || !!data.meta.signedAt;
  return (
    <DocPreview
      path={`/estimates/${data.id}/document`}
      title={t('plan.ct.docFile')}
      fileName={[t('plan.ct.docFile'), customerName, data.estimateNo].filter(Boolean).join('_')}
      onClose={() => (sig ? setOpen('drop') : onClose())}
      transform={transform}
      onHtml={(h) => setSaved(signatureIn(h))}
      sign={{
        signed,
        label: t(signed ? 'plan.ct.signedBtn' : 'plan.ct.signBtn'),
        onSign: () => setOpen('sign'),
      }}
      footer={
        <>
          {sig && <p>{t('plan.ct.notUploaded')}</p>}
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => setOpen('upload')}
          >
            {t('plan.ct.upload')}
          </button>
        </>
      }
    >
      {open === 'sign' && (
        <SignPage
          name={customerName.trim().slice(0, 40) || '고객'}
          had={had}
          canSign={canEdit}
          onClose={() => setOpen(null)}
          onDone={(x) => {
            setSig(x);
            setOpen(null);
          }}
        />
      )}
      {open === 'upload' && (
        <UploadSheet
          estimateId={data.id}
          signature={sig}
          signed={signed}
          onClose={() => setOpen(null)}
          onUploaded={onUploaded}
        />
      )}
      <ConfirmModal
        open={open === 'drop'}
        title={t('plan.ct.dropTitle')}
        message={t('plan.ct.dropAsk')}
        confirmLabel={t('plan.ct.dropGo')}
        danger
        onConfirm={onClose}
        onClose={() => setOpen(null)}
      />
    </DocPreview>
  );
}

/** 이미 있는 계약서 — 전자계약서(올린 때마다)와 종이 계약서 사진 */
export interface OldDocs {
  contractId: string | null;
  revisions: { id: string; kind: string; createdAt: string; byName: string | null }[];
  papers: number;
}
/** 견적이 바뀔 때마다 다시 읽는다. 하나도 없으면 null */
export function useOldDocs(est: EstimateDetailData | null) {
  const [docs, setDocs] = useState<OldDocs | null>(null);
  const id = est?.id;
  const load = useCallback(async () => {
    if (!id) return setDocs(null);
    try {
      const [r, files] = await Promise.all([
        api<{
          contractId: string | null;
          revisions: (OldDocs['revisions'][number] & { hasDocument: boolean })[];
        }>(`/estimates/${id}/revisions`),
        api<{ kind: string }[]>(`/estimates/${id}/files`),
      ]);
      const papers = files.filter((f) => f.kind === 'PAPER').length;
      setDocs(
        r.contractId || papers
          ? { ...r, revisions: r.revisions.filter((x) => x.hasDocument), papers }
          : null,
      );
    } catch {
      setDocs(null);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load, est]);
  return { docs, reload: load };
}

export function OldDocsSheet({
  docs,
  onClose,
  onOpen,
  onPaper,
}: {
  docs: OldDocs;
  onClose: () => void;
  onOpen: (path: string) => void;
  onPaper: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('plan.ct.old')} onClose={onClose}>
      <div className={s.docList}>
        {docs.contractId && (
          <button type="button" className={s.btn} onClick={() => onOpen('/document')}>
            <FileText size={20} aria-hidden />
            {t('plan.ct.oldNow')}
          </button>
        )}
        {docs.papers > 0 && (
          <button type="button" className={s.btn} onClick={onPaper}>
            <ImageIcon size={20} aria-hidden />
            {t('plan.ct.oldPaper')} {docs.papers}
          </button>
        )}
        {docs.revisions.map((r) => (
          <button
            key={r.id}
            type="button"
            className={s.btn}
            onClick={() => onOpen(`/revisions/${r.id}/document`)}
          >
            <FileText size={20} aria-hidden />
            <span>
              {tDyn(`ui.doc.kind.${r.kind}`, r.kind)}
              <small>{[fmtDateTime(r.createdAt), r.byName].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/**
 * 직접 업로드 — 종이 계약서를 찍어 올리고, 총 금액·계약금·이사일을 넣어 계약으로 접수한다(→ 계약미승인).
 * 이미 서명한 계약이 있으면 사진만 더 올린다.
 */
export function PaperSheet({
  data,
  papers,
  canEdit,
  onClose,
  onChange,
  onDone,
}: {
  data: EstimateDetailData;
  /** 올려 둔 종이 계약서 장수 */
  papers: number;
  canEdit: boolean;
  onClose: () => void;
  onChange: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const b2b = data.estimateForm === 'B2B';
  const num = (v: string | number | null | undefined) => (Number(v) > 0 ? String(Number(v)) : '');
  const [total, setTotal] = useState(num(data.totalAmount));
  const [deposit, setDeposit] = useState(
    data.depositAmount == null ? '' : String(Number(data.depositAmount)),
  );
  const [moveDate, setMoveDate] = useState(data.lead?.moveDate?.slice(0, 10) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const receivable = canEdit && !data.meta.signedAt;
  const missing = [
    !papers && t('plan.ct.pPhoto'),
    !(Number(total) > 0) && t('plan.ct.pTotal'),
    deposit === '' && t('est.deposit'),
    !moveDate && t('plan.ct.pMoveDate'),
  ].filter(Boolean);
  const over = deposit !== '' && Number(total) > 0 && Number(deposit) > Number(total);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ approvalRequested: boolean; message?: string }>(
        `/estimates/${data.id}/upload-paper`,
        {
          method: 'POST',
          body: JSON.stringify({
            totalAmount: Number(total),
            depositAmount: Number(deposit),
            moveDate,
          }),
        },
      );
      toast(
        r.approvalRequested
          ? { type: 'info', title: r.message ?? '' }
          : { type: 'success', title: t('plan.ct.pDone') },
      );
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('plan.ct.failed'));
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t(canEdit ? 'plan.ct.paper' : 'plan.ct.oldPaper')}
      onClose={() => !busy && onClose()}
    >
      <EstimateFiles estimateId={data.id} canEdit={canEdit} paper onChange={onChange} />
      {receivable && (
        <>
          <div className={s.paperForm}>
            <div className={s.muted}>{t('plan.ct.pDesc')}</div>
            <div>
              <Need label={t('plan.ct.pTotal')} />
              <UnitField
                value={total}
                unit="원"
                ariaLabel={t('plan.ct.pTotal')}
                disabled={busy || b2b}
                onChange={setTotal}
              />
              {b2b && <div className={s.muted}>{t('plan.ct.pB2b')}</div>}
            </div>
            <div>
              <Need label={t('est.deposit')} />
              <UnitField
                value={deposit}
                unit="원"
                ariaLabel={t('est.deposit')}
                disabled={busy}
                onChange={setDeposit}
              />
            </div>
            <div>
              <Need label={t('plan.ct.pMoveDate')} />
              <DatePicker
                value={moveDate}
                onChange={setMoveDate}
                disabled={busy}
                aria-label={t('plan.ct.pMoveDate')}
              />
            </div>
          </div>
          {(error || over) && (
            <div className={s.offline} role="alert">
              {error ?? t('plan.ct.pOver')}
            </div>
          )}
          {missing.length > 0 && (
            <div className={s.muted}>{t('plan.ct.pMissing', { v0: missing.join(', ') })}</div>
          )}
          <div className={s.sheetFoot}>
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              disabled={busy || over || missing.length > 0}
              onClick={() => void submit()}
            >
              {t('plan.ct.pGo')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/** 꼭 넣어야 하는 칸 이름 */
function Need({ label }: { label: string }) {
  return (
    <span className={s.fieldLabel}>
      {label} <i>*</i>
    </span>
  );
}
