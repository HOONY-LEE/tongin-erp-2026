import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import { Checkbox } from '../../ui';
import { SignaturePad } from '../SignaturePad';
import {
  CONTRACT_NOTICES,
  MOVING_TERMS,
  MOVING_TERMS_TITLE,
  PRIVACY_NOTICE,
} from './contractTerms';
import p from './docPreview.module.css';

export interface Signature {
  signature: string;
  signerName: string;
  agree: boolean;
}
/** 받은 서명 — 문서에 들어 있는 것이나 방금 받은 것 */
export interface Had {
  image: string;
  text: string;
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
      <h3>{t('sign.privacyTitle')}</h3>
      {PRIVACY_NOTICE.map((x) => (
        <section key={x.title}>
          <h4>{x.title}</h4>
          {x.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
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
export function SignPage({
  name,
  had,
  canSign,
  busy = false,
  error,
  onClose,
  onDone,
}: {
  /** 서명하는 사람 — 접수의 고객명을 그대로 쓴다 */
  name: string;
  had: Had | null;
  canSign: boolean;
  /** 서명을 보내는 중(고객 화면) */
  busy?: boolean;
  error?: string | null;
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
            {error && (
              <p className={p.error} role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
      {canSign && (
        <footer className={p.signFoot}>
          {again ? (
            <>
              {had && (
                <button type="button" className={p.btn} onClick={() => setAgain(false)}>
                  {t('plan.ct.keep')}
                </button>
              )}
              <button
                type="button"
                className={`${p.btn} ${p.btnPrimary}`}
                disabled={!signature || !agree || busy}
                onClick={() => signature && onDone({ signature, signerName: name, agree: true })}
              >
                {t('plan.ct.signDone')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={`${p.btn} ${p.btnPrimary}`}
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
