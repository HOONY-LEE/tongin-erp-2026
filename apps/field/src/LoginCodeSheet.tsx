import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, X } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { api, ApiError } from '@web/lib/api';
import { clearLoginNotice } from './push';
import s from './planner.module.css';

/** 앱이 켜져 있는 동안 새 로그인이 있는지 보는 간격 */
const LOOK_MS = 4000;
/** 번호를 띄워 둔 동안 로그인이 됐는지 보는 간격 */
const DONE_MS = 1500;
/** '로그인되었습니다'를 보여 주는 시간 */
const CLOSE_MS = 2000;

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
  const [codeId, setCodeId] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [until, setUntil] = useState(0);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const issue = useCallback(async () => {
    setError(null);
    setCode(null);
    try {
      const r = await api<{ id: string; code: string; seconds: number }>('/auth/app-code', {
        method: 'POST',
      });
      setCode(r.code);
      setCodeId(r.id);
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

  // PC에서 번호를 넣어 로그인되면 '로그인되었습니다'로 바꾸고 저절로 닫는다
  const watching = !!codeId && !over && !done;
  useEffect(() => {
    if (!watching) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      api<{ done: boolean }>(`/auth/app-code/${codeId}`)
        .then((r) => r.done && setDone(true))
        .catch(() => undefined);
    };
    const id = setInterval(look, DONE_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', look);
    };
  }, [watching, codeId]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!done) return;
    clearLoginNotice();
    const id = setTimeout(() => close.current(), CLOSE_MS);
    return () => clearTimeout(id);
  }, [done]);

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
        {done && (
          <div className={s.loginDone} role="status">
            <CircleCheck size={56} strokeWidth={1.75} aria-hidden />
            <b>{t('plan.code.done')}</b>
            <span>{t('plan.code.doneSub')}</span>
          </div>
        )}
        <div className={s.loginCode} hidden={done}>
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
        <p className={s.muted} hidden={done}>
          {t(from ? 'plan.code.warn' : 'plan.code.how')}
        </p>
        {!done && (over || error) && (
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

/**
 * 웹·데스크톱에서 번호를 기다리는 내 로그인이 있으면 알려 준다(같은 로그인은 한 번만).
 * 앱이 켜져 있으면 몇 초마다, 알림이 오거나 앱으로 돌아오면 바로 본다.
 */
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
    // 알림이 왔거나(앱이 켜진 채) 눌렀다 — 누른 것은 닫았던 창이라도 다시 띄운다
    const onPush = (e: MessageEvent<{ type?: string; clicked?: boolean }>) => {
      if (e.data?.type !== 'login') return;
      if (e.data.clicked) seen = '';
      look();
    };
    look();
    const id = setInterval(look, LOOK_MS);
    document.addEventListener('visibilitychange', look);
    navigator.serviceWorker?.addEventListener('message', onPush);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', look);
      navigator.serviceWorker?.removeEventListener('message', onPush);
    };
  }, [on]);
  return [pending, useCallback(() => setPending(null), [])];
}
