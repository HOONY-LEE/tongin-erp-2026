import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, PasswordInput } from '../ui';
import { api, ApiError } from '../../lib/api';
import { PasswordMeter } from './PasswordMeter';
import { passwordOk } from './passwordRules';
import styles from './account.module.css';

/**
 * 임시 비밀번호로 들어온 사람이 처음 보는 화면 — 자기 비밀번호로 바꾸게 권한다.
 * '다음에 변경하기'로 넘기면 그날은 묻지 않고, 다음 날 다시 묻는다(AuthContext).
 */
export function ForcePasswordChange({
  onDone,
  onLater,
}: {
  onDone: () => Promise<void>;
  onLater: () => void;
}) {
  const { t } = useTranslation();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !!cur && passwordOk(next) && next === again && next !== cur;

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
        />
        <PasswordMeter value={next} current={cur} />
        <PasswordInput
          label={t('account.pw.again')}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          autoComplete="new-password"
          showToggle
          fullWidth
          error={again && again !== next ? t('account.pw.mismatch') : undefined}
        />
        {error && <span className={styles.forceErr}>{error}</span>}
        <Button variant="primary" type="submit" disabled={!ready || busy}>
          {busy ? t('account.pw.saving') : t('account.force.save')}
        </Button>
        <Button variant="outline" type="button" onClick={onLater} disabled={busy}>
          {t('account.force.later')}
        </Button>
      </form>
    </div>
  );
}
