import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LoginVerifyStep } from '@tongin/shared';
import { useAuth } from '../../auth/AuthContext';
import { api, ApiError } from '../../lib/api';
import styles from './loginVerify.module.css';

const FIELD_URL = 'tongin-field.vercel.app';

/**
 * 비밀번호 다음 단계 — 인증번호 6자리.
 *  - 휴대폰 앱(SMS): 처음 쓰는 휴대폰이면 등록된 번호로 온 문자
 *  - 웹·데스크톱(APP): 휴대폰 앱이 보여 주는 번호
 * 관리자가 내준 번호도 같은 칸에 넣는다.
 */
export function LoginVerify({
  step: first,
  onBack,
}: {
  step: LoginVerifyStep;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { verifyLogin } = useAuth();
  const [step, setStep] = useState(first);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(first.wait ?? 0);
  const sms = step.kind === 'SMS';

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = async (value: string) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      await verifyLogin(step.challengeId, value);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('signin.failed'));
      setCode('');
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api<LoginVerifyStep>('/auth/login/resend', {
        method: 'POST',
        body: JSON.stringify({ challengeId: step.challengeId }),
      });
      setStep(next);
      setWait(next.wait ?? 0);
      setCode('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('signin.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.verify}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(code);
      }}
    >
      <h1>{t('signin.verify.title')}</h1>
      <p>
        {sms
          ? step.phone
            ? t('signin.verify.sms', { v0: step.phone })
            : t('signin.verify.noPhone')
          : step.appReady
            ? t(step.pushed ? 'signin.verify.appPushed' : 'signin.verify.app')
            : t('signin.verify.appFirst', { v0: FIELD_URL })}
      </p>
      <input
        className={styles.code}
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(v);
          setError(null);
          if (v.length === 6) void submit(v);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        aria-label={t('signin.verify.title')}
        aria-invalid={!!error}
        disabled={busy}
        autoFocus
      />
      {error && (
        <span className={styles.error} role="alert">
          {error}
        </span>
      )}
      <button type="submit" className={styles.primary} disabled={busy || code.length !== 6}>
        {busy ? t('signin.verify.checking') : t('signin.verify.submit')}
      </button>
      <div className={styles.links}>
        <button type="button" onClick={onBack} disabled={busy}>
          {t('signin.verify.back')}
        </button>
        {sms && step.phone && (
          <button type="button" onClick={() => void resend()} disabled={busy || wait > 0}>
            {wait > 0 ? t('signin.verify.wait', { v0: wait }) : t('signin.verify.resend')}
          </button>
        )}
      </div>
      <small>{t('signin.verify.help')}</small>
    </form>
  );
}
