import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, PasswordInput } from '../ui';
import { api, ApiError } from '../../lib/api';
import styles from './account.module.css';

/**
 * 임시 비밀번호로 들어온 사람이 처음 보는 화면 — 자기 비밀번호로 바꿔야 다른 화면이 열린다.
 * (서버도 바꾸기 전에는 /auth/* 말고는 받지 않는다)
 */
export function ForcePasswordChange({
  loginId,
  onDone,
  onLogout,
}: {
  loginId: string;
  onDone: () => Promise<void>;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rulesOk = next.length >= 8 && /[A-Za-z]/.test(next) && /[0-9]/.test(next);
  const ready = !!cur && rulesOk && next === again && next !== cur;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: cur, newPassword: next }),
      });
      await onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('account.pw.saveFailed'));
      setBusy(false);
    }
  };

  return (
    <div className={styles.forceWrap}>
      <form
        className={styles.forceCard}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void save();
        }}
      >
        <h1>{t('account.force.title')}</h1>
        <p>{t('account.force.desc', { v0: loginId })}</p>
        <PasswordInput
          label={t('account.force.temp')}
          value={cur}
          onChange={(e) => setCur(e.target.value)}
          autoComplete="current-password"
          showToggle
          fullWidth
          autoFocus
        />
        <PasswordInput
          label={t('account.pw.new')}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          showToggle
          fullWidth
          error={next && !rulesOk ? t('account.force.rule') : undefined}
        />
        <PasswordInput
          label={t('account.pw.again')}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          autoComplete="new-password"
          showToggle
          fullWidth
          error={again && again !== next ? t('account.pw.mismatch') : undefined}
        />
        {!error && next && next === cur && (
          <span className={styles.forceErr}>{t('account.pw.mustDiffer')}</span>
        )}
        {error && <span className={styles.forceErr}>{error}</span>}
        <Button variant="primary" type="submit" disabled={!ready || busy} style={{ width: '100%' }}>
          {busy ? t('account.pw.saving') : t('account.force.save')}
        </Button>
        <Button variant="ghost" type="button" onClick={onLogout} style={{ width: '100%' }}>
          {t('account.force.logout')}
        </Button>
      </form>
    </div>
  );
}
