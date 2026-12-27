import i18n from '../i18n';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { Button, Modal, Skeleton } from '../components/ui';
import { DocPreview, type PageNav } from '../components/estimate/doc/DocPreview';
import { SignPage, type Signature } from '../components/estimate/doc/SignPage';
import doc from '../components/estimate/doc/docPreview.module.css';
import { SERVICE_UNAVAILABLE, toApiError } from '../lib/api';
import styles from './publicSign.module.css';

interface View {
  customerName: string;
  estimateNo: string;
  contractNo: string;
  totalAmount: number;
  depositAmount: number;
  balanceAmount: number;
  vatIncluded: boolean;
  signed: boolean;
  signedAt: string | null;
  signerName: string | null;
  deposit: {
    account: string | null;
    holder: string;
    paid: boolean;
    paidAt: string | null;
    dueAt: string | null;
  } | null;
}

const won = (v: number) => i18n.t('sign.won', { v0: Math.round(v).toLocaleString('ko-KR') });
const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('ko-KR', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

/** 공개 API — 로그인 토큰을 붙이지 않는다(고객 휴대폰에서 열리는 화면) */
async function call(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api/public/sign/${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new Error(SERVICE_UNAVAILABLE);
  }
  if (!res.ok) throw await toApiError(res, `/public/sign/${path}`);
  return res;
}
const loadDoc = async (path: string) => (await call(path)).text();

/**
 * 고객이 문자 링크로 여는 계약서(/s/:token) — 로그인 없이. 화면 가득 계약서만 보이고 '다음'으로 넘긴다.
 * 마지막 쪽(또는 서명 칸)에서 서명한다. 계약금 계좌는 아래 한 줄에서 연다.
 */
export default function PublicSign() {
  const { t } = useTranslation();
  const { token = '' } = useParams<{ token: string }>();
  const key = encodeURIComponent(token);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<'sign' | 'account' | 'thanks' | null>(null);
  const [signError, setSignError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [docVer, setDocVer] = useState(0);

  const load = useCallback(async () => {
    try {
      setView((await (await call(key)).json()) as View);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('sign.openFailed'));
    }
  }, [key, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // 입금을 기다리는 동안에는 가끔 다시 확인해 '입금 확인됨'을 바로 보여 준다
  const waiting = !!view?.deposit && !view.deposit.paid;
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => void load(), 15_000);
    return () => clearInterval(id);
  }, [waiting, load]);

  const submit = async (sig: Signature) => {
    setBusy(true);
    setSignError(null);
    try {
      const res = await call(key, { method: 'POST', body: JSON.stringify(sig) });
      setView((await res.json()) as View);
      setDocVer((x) => x + 1);
      setOpen('thanks');
    } catch (e) {
      setSignError(e instanceof Error ? e.message : t('sign.signFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (!view) {
    return (
      <div className={styles.center}>
        {error ? (
          <div className={styles.errorBig}>
            <p>{error}</p>
            <p>
              {t('sign.linkHelp1')}
              <a href="tel:1899-0123"> 1899-0123</a>
              {t('sign.linkHelp2')}
            </p>
          </div>
        ) : (
          <Skeleton width="min(92vw, 560px)" height="70vh" radius={6} />
        )}
      </div>
    );
  }

  const dep = view.deposit;
  const openSign = () => {
    setSignError(null);
    setOpen('sign');
  };
  const footer = ({ at, last, go }: PageNav) => (
    <>
      {dep && (
        <div className={styles.deposit}>
          <span>
            {t('sign.deposit')} <b>{won(view.depositAmount)}</b>
          </span>
          {dep.paid ? (
            <span className={styles.done}>
              <Check size={16} aria-hidden /> {t('sign.paidShort')}
            </span>
          ) : (
            <button type="button" className={styles.link} onClick={() => setOpen('account')}>
              {t('sign.showAccount')}
            </button>
          )}
        </div>
      )}
      <div className={styles.nav}>
        {at > 0 && (
          <button type="button" className={doc.btn} onClick={() => go(at - 1)}>
            {t('sign.prev')}
          </button>
        )}
        {at < last ? (
          <button
            type="button"
            className={`${doc.btn} ${doc.btnPrimary}`}
            onClick={() => go(at + 1)}
          >
            {t('sign.next')}
          </button>
        ) : view.signed ? (
          <span className={styles.done}>
            <Check size={18} aria-hidden /> {t('sign.signedDone')}
          </span>
        ) : (
          <button type="button" className={`${doc.btn} ${doc.btnPrimary}`} onClick={openSign}>
            {t('sign.goSign')}
          </button>
        )}
      </div>
    </>
  );

  return (
    <DocPreview
      key={docVer}
      path={`${key}/document`}
      load={loadDoc}
      title={t('sign.docTitle')}
      fileName={[t('sign.docTitle'), view.customerName, view.contractNo].filter(Boolean).join('_')}
      sign={
        view.signed ? undefined : { signed: false, label: t('plan.ct.signBtn'), onSign: openSign }
      }
      footer={footer}
    >
      {open === 'sign' && (
        <SignPage
          name={view.customerName.trim().slice(0, 40) || '고객'}
          had={null}
          canSign
          busy={busy}
          error={signError}
          onClose={() => !busy && setOpen(null)}
          onDone={(sig) => void submit(sig)}
        />
      )}
      <Modal
        open={open === 'account' || open === 'thanks'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open === 'thanks' ? t('sign.signedDone') : t('sign.depositPay')}
        footer={
          <Button variant="primary" onClick={() => setOpen(null)}>
            {t('sign.close')}
          </Button>
        }
      >
        <div className={styles.pay}>
          {open === 'thanks' && <p>{t('sign.thanks')}</p>}
          {dep && !dep.paid && (
            <>
              <div className={styles.account}>
                <div>
                  <b>{dep.account}</b>
                  <div>
                    {t('sign.holder')} {dep.holder}
                  </div>
                </div>
                <Button
                  variant="outline"
                  leftIcon={copied ? <Check size={14} /> : <Copy size={14} />}
                  onClick={() => {
                    const acct = (dep.account ?? '').split(' ').slice(1).join(' ');
                    void navigator.clipboard
                      ?.writeText(acct || dep.account || '')
                      .then(() => setCopied(true))
                      .catch(() => undefined);
                  }}
                >
                  {copied ? t('sign.copied') : t('sign.copyAccount')}
                </Button>
              </div>
              <p>
                {t('sign.deposit')} {won(view.depositAmount)}
                {t('sign.payPlease')}
                {dep.dueAt ? t('sign.until', { v0: when(dep.dueAt) }) : ''}
              </p>
            </>
          )}
        </div>
      </Modal>
    </DocPreview>
  );
}
