import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { api, ApiError } from '@web/lib/api';
import s from './planner.module.css';

export interface PendingLogin {
  id: string;
  client: string;
  label: string | null;
  createdAt: string;
}

/** 웹·데스크톱 로그인에 넣을 번호 — 3분 동안 쓰고, 다시 받으면 앞 번호는 못 쓴다 */
export function LoginCodeSheet({
  from,
  onClose,
}: {
  /** 지금 번호를 기다리는 로그인(있으면 어디서 하는지 보여 준다) */
  from?: PendingLogin | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState<string | null>(null);
  const [until, setUntil] = useState(0);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const issue = useCallback(async () => {
    setError(null);
    setCode(null);
    try {
      const r = await api<{ code: string; seconds: number }>('/auth/app-code', { method: 'POST' });
      setCode(r.code);
      setUntil(Date.now() + r.seconds * 1000);
      setLeft(r.seconds);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('plan.code.failed'));
    }
  }, [t]);
  useEffect(() => void issue(), [issue]);
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 500);
    return () => clearInterval(id);
  }, [until]);

  const over = !!code && left <= 0;
  const where = from && [from.client === 'DESKTOP' ? t('plan.code.desktop') : null, from.label];
  return (
    <div className={s.overlay} onClick={onClose}>
      <div
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={t('plan.code.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>{t('plan.code.title')}</h2>
          <button
            type="button"
            className={s.iconBtn}
            onClick={onClose}
            aria-label={t('plan.close')}
          >
            <X size={22} />
          </button>
        </div>
        <div className={s.loginCode}>
          {where && (
            <span>
              {t('plan.code.from', { v0: where.filter(Boolean).join(' · ') || t('plan.code.web') })}
            </span>
          )}
          <b data-over={over || undefined} aria-live="polite">
            {code ? `${code.slice(0, 3)} ${code.slice(3)}` : '··· ···'}
          </b>
          {error ? (
            <span role="alert">{error}</span>
          ) : (
            <span>
              {over
                ? t('plan.code.over')
                : t('plan.code.left', {
                    v0: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`,
                  })}
            </span>
          )}
        </div>
        <p className={s.muted}>{t(from ? 'plan.code.warn' : 'plan.code.how')}</p>
        {(over || error) && (
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary} ${s.btnBlock}`}
            onClick={() => void issue()}
          >
            {t('plan.code.again')}
          </button>
        )}
      </div>
    </div>
  );
}

/** 앱을 열었을 때 웹·데스크톱에서 번호를 기다리는 내 로그인이 있으면 알려 준다(같은 로그인은 한 번만) */
export function usePendingLogin(): [PendingLogin | null, () => void] {
  const { user } = useAuth();
  const on = !!user?.loginCode;
  const [pending, setPending] = useState<PendingLogin | null>(null);
  useEffect(() => {
    if (!on) return;
    let seen = '';
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      api<{ pending: PendingLogin | null }>('/auth/app-code/pending')
        .then(({ pending: p }) => {
          if (p && p.id !== seen) {
            seen = p.id;
            setPending(p);
          }
        })
        .catch(() => undefined);
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [on]);
  return [pending, useCallback(() => setPending(null), [])];
}
