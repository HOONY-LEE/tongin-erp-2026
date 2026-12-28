import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { api } from '@web/lib/api';
import { askPushLater, disablePush, enablePush, pushState, shouldAskPush, syncPush } from './push';
import { isApprover } from './approver';
import { useToast } from './ui';
import s from './planner.module.css';

/** 켜기 — 허락 창에서 막았거나 실패하면 알려 준다 */
function useEnable() {
  const { t } = useTranslation();
  const toast = useToast();
  return async () => {
    try {
      const next = await enablePush();
      if (next === 'on') toast({ type: 'success', title: t('plan.push.onDone') });
      else if (next === 'denied') toast({ type: 'error', title: t('plan.push.denied') });
      return next;
    } catch {
      toast({ type: 'error', title: t('plan.push.failed') });
      return pushState();
    }
  };
}

/** 로그인 확인 알림을 켜겠냐고 묻는 카드 — 확인된 휴대폰에서만, '나중에'면 일주일 뒤에 다시 */
export function PushAsk() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const enable = useEnable();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  // 로그인 확인을 받는 휴대폰 + 승인 요청을 받는 대표
  const approver = isApprover(user);
  const on = !!user?.loginCode || approver;
  useEffect(() => {
    if (!on) return;
    syncPush();
    if (!shouldAskPush()) return;
    // 서버에 알림 열쇠가 있을 때만 묻는다
    api<{ key: string | null }>('/auth/push')
      .then((r) => setShow(!!r.key))
      .catch(() => undefined);
  }, [on]);
  if (!on || !show) return null;
  return (
    <section
      className={s.pushAsk}
      aria-label={t(approver ? 'plan.push.titleAppr' : 'plan.push.title')}
    >
      <BellRing size={22} aria-hidden />
      <div>
        <b>{t(approver ? 'plan.push.titleAppr' : 'plan.push.title')}</b>
        <p>{t(approver ? 'plan.push.askAppr' : 'plan.push.ask')}</p>
      </div>
      <div className={s.pushAskBtns}>
        <button
          type="button"
          className={s.btn}
          onClick={() => {
            askPushLater();
            setShow(false);
          }}
        >
          {t('plan.push.later')}
        </button>
        <button
          type="button"
          className={`${s.btn} ${s.btnPrimary}`}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void enable().then((next) => {
              setBusy(false);
              if (next !== 'off') setShow(false);
            });
          }}
        >
          {t('plan.push.enable')}
        </button>
      </div>
    </section>
  );
}

/** 설정 > 로그인 확인 알림 */
export function PushSetting() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const enable = useEnable();
  const [state, setState] = useState(pushState);
  const [busy, setBusy] = useState(false);
  const approver = isApprover(user);
  if (!user?.loginCode && !approver) return null;
  const canToggle = state === 'on' || state === 'off';
  const pick = async (on: boolean) => {
    if (busy || on === (state === 'on')) return;
    setBusy(true);
    if (on) setState(await enable());
    else {
      try {
        await disablePush();
      } catch {
        toast({ type: 'error', title: t('plan.push.failed') });
      }
      setState(pushState());
    }
    setBusy(false);
  };
  return (
    <div className={s.field}>
      <span className={s.fieldLabel}>
        {t(approver ? 'plan.push.titleAppr' : 'plan.push.title')}
      </span>
      {canToggle ? (
        <div className={s.choice}>
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              className={s.choiceItem}
              style={{ minHeight: 48 }}
              aria-pressed={(state === 'on') === v}
              disabled={busy}
              onClick={() => void pick(v)}
            >
              {t(v ? 'plan.push.on' : 'plan.push.off')}
            </button>
          ))}
        </div>
      ) : null}
      <div className={s.muted}>
        {t(
          state === 'install'
            ? 'plan.push.install'
            : state === 'denied'
              ? 'plan.push.denied'
              : state === 'unsupported'
                ? 'plan.push.unsupported'
                : approver
                  ? 'plan.push.askAppr'
                  : 'plan.push.hint',
        )}
      </div>
    </div>
  );
}
