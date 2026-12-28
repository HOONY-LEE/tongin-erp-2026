import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOGIN_LEVELS, type LoginLevel, type LoginSecurity as Security } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, ConfirmModal, Input, useToast } from '../../components/ui';
import styles from './access.module.css';

/** 로그인 보안 — 전체관리자가 인증 단계를 정한다. 낮추는 것은 언제든, 올리면 확인 안 된 로그인은 다시 로그인한다 */
export default function LoginSecurity() {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState<Security | null>(null);
  const [level, setLevel] = useState<LoginLevel>('PASSWORD');
  const [ids, setIds] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const fill = useCallback((d: Security) => {
    setData(d);
    setLevel(d.level);
    setIds(d.testLoginIds.join(', '));
  }, []);
  useEffect(() => {
    api<Security>('/accounts/login-security')
      .then(fill)
      .catch((e) =>
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('acc.loadFailed') }),
      );
  }, [fill, toast, t]);

  if (!data) return <div className={styles.muted}>{t('acc.sec.loading')}</div>;

  const list = ids
    .split(/[\s,]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const dirty = level !== data.level || list.join() !== data.testLoginIds.join();
  const up = LOGIN_LEVELS.indexOf(level) > LOGIN_LEVELS.indexOf(data.level);

  const save = async () => {
    setBusy(true);
    try {
      fill(
        await api<Security>('/accounts/login-security', {
          method: 'PUT',
          body: JSON.stringify({ level, testLoginIds: list }),
        }),
      );
      toast({ type: 'success', title: t('acc.sec.saved') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('acc.saveFailed') });
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <div className={styles.sec}>
      <section>
        <h2>{t('acc.sec.level')}</h2>
        <div className={styles.secLevels} role="radiogroup" aria-label={t('acc.sec.level')}>
          {LOGIN_LEVELS.map((l, i) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={level === l}
              className={styles.secLevel}
              onClick={() => setLevel(l)}
            >
              <b>
                {t('acc.sec.step', { v0: i + 1 })} · {t(`acc.sec.${l}.name`)}
              </b>
              <span>{t(`acc.sec.${l}.desc`)}</span>
              {data.level === l && <em>{t('acc.sec.now')}</em>}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>{t('acc.sec.test')}</h2>
        <Input
          value={ids}
          onChange={(e) => setIds(e.target.value)}
          placeholder="login_id, login_id"
          aria-label={t('acc.sec.test')}
          autoComplete="off"
        />
        <span className={styles.sub}>{t('acc.sec.testHelp')}</span>
      </section>

      <section>
        <h2>{t('acc.sec.ready')}</h2>
        <span>{t('acc.sec.readyN', { v0: data.ready, v1: data.active })}</span>
        <span>{t('acc.sec.noPhoneN', { v0: data.noPhone.length })}</span>
        {data.noPhone.length > 0 && (
          <span className={styles.sub}>
            {data.noPhone
              .slice(0, 20)
              .map((u) => (u.name ? `${u.name}(${u.loginId})` : u.loginId))
              .join(', ')}
            {data.noPhone.length > 20 && ` ${t('acc.sec.more', { v0: data.noPhone.length - 20 })}`}
          </span>
        )}
      </section>

      <div>
        <Button variant="primary" disabled={!dirty || busy} onClick={() => setAsking(true)}>
          {t('acc.sec.save')}
        </Button>
      </div>
      <ConfirmModal
        open={asking}
        title={t('acc.sec.save')}
        message={t(up ? 'acc.sec.askUp' : 'acc.sec.ask', { v0: t(`acc.sec.${level}.name`) })}
        confirmLabel={t('acc.sec.save')}
        busy={busy}
        onConfirm={() => void save()}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}
