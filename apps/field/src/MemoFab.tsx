import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, X } from 'lucide-react';
import { api, ApiError } from '@web/lib/api';
import { useAuth } from '@web/auth/AuthContext';
import { dropDraft, readDraft, writeDraft } from '@web/components/estimate/draft';
import { useToast } from './ui';
import s from './planner.module.css';

/**
 * 견적 메모 — 오른쪽 아래에 떠 있는 단추를 누르면 메모장이 열리고, 저장을 누르면 저장하고 닫힌다
 * (바깥을 눌러 닫거나 앱을 내려도 적던 글을 잃지 않게 저장한다).
 * 고객 계약서 1쪽 왼쪽 칸에 나온다(기업이전 문서에는 나오지 않는다). 저장이 안 되면 적던 글을 그대로 둔 채 다시 연다.
 */
export function MemoFab({
  estimateId,
  memo,
  canEdit,
  onContract,
  onSaved,
}: {
  estimateId: string;
  memo: string | null;
  canEdit: boolean;
  /** 고객 계약서에 나오는 견적인가(기업이전이 아니면) */
  onContract: boolean;
  onSaved: (memo: string | null) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { user } = useAuth();
  const key = `${user?.userId}.${estimateId}.memo`;
  /** 저장 못 하고 닫힌 글 — 되살려 메모장을 열어 둔다(그 사이 메모가 바뀌었으면 아래에 붙인다) */
  const [kept] = useState<string | null>(() => {
    const d = canEdit ? readDraft<string>(key) : null;
    if (!d || d.form.trim() === (memo ?? '')) return null;
    return d.base === JSON.stringify(memo ?? '') || !memo ? d.form : `${memo}\n\n${d.form}`;
  });
  const [open, setOpen] = useState(kept !== null);
  /** 적던 글 — 손대지 않았으면 null(서버 메모를 그대로 보여 준다) */
  const [draft, setDraft] = useState<string | null>(kept);
  useEffect(() => {
    if (draft === null) dropDraft(key);
    else writeDraft(key, memo ?? '', draft);
  }, [key, draft, memo]);
  const text = draft ?? memo ?? '';

  // 저장은 한 번에 하나씩 차례로 — 늦게 끝난 옛 저장이 새 글을 덮지 않게
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ draft, memo, onSaved });
  latest.current = { draft, memo, onSaved };
  const alive = useRef(true);
  /** 마지막으로 저장을 맡긴 글 — 같은 글을 두 번 보내지 않게 */
  const sent = useRef<string | null>(null);

  const save = useCallback(
    (quiet = false) => {
      const { draft: now, memo: before } = latest.current;
      if (now === null || now === sent.current) return;
      if (sent.current === null && now.trim() === (before ?? '')) {
        setDraft(null);
        return;
      }
      sent.current = now;
      queue.current = queue.current.then(async () => {
        try {
          const r = await api<{ memo: string | null }>(`/estimates/${estimateId}/memo`, {
            method: 'PUT',
            body: JSON.stringify({ memo: now }),
            // 앱을 내리거나 화면을 떠나도 끝까지 보낸다
            keepalive: true,
          });
          if (sent.current === now) sent.current = null;
          latest.current.onSaved(r.memo);
          setDraft((d) => (d === now ? null : d));
          if (!quiet) toast({ type: 'success', title: t('est.memoSaved') });
        } catch (e) {
          if (sent.current === now) sent.current = null;
          toast({ type: 'error', title: e instanceof ApiError ? e.message : t('est.saveFailed') });
          if (alive.current) setOpen(true);
        }
      });
    },
    [estimateId, t, toast],
  );
  const saveRef = useRef(save);
  saveRef.current = save;

  const close = () => {
    setOpen(false);
    save();
  };

  // 메모장을 연 채로 앱을 내리거나 다른 화면으로 가도 저장한다
  useEffect(() => {
    alive.current = true;
    const onHide = () => {
      if (document.visibilityState === 'hidden') saveRef.current(true);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onHide);
      saveRef.current(true);
    };
  }, []);

  if (!canEdit && !memo) return null;
  return (
    <>
      <button
        type="button"
        className={s.memoFab}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={memo ? `${t('est.memoTitle')} — ${t('est.memoHas')}` : t('est.memoTitle')}
      >
        <Pencil size={24} aria-hidden />
        {memo && <span className={s.memoFabDot} aria-hidden />}
      </button>
      {open && (
        <div
          className={s.overlay}
          onClick={close}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !e.nativeEvent.isComposing) close();
          }}
        >
          <div
            className={`${s.sheet} ${s.memoSheet}`}
            role="dialog"
            aria-modal="true"
            aria-label={t('est.memoTitle')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={s.sheetHead}>
              <h2 className={s.sheetTitle}>{t('est.memoTitle')}</h2>
              {canEdit ? (
                <button
                  type="button"
                  className={`${s.btn} ${s.btnPrimary} ${s.memoSave}`}
                  onClick={close}
                >
                  {t('est.save')}
                </button>
              ) : (
                <button
                  type="button"
                  className={s.iconBtn}
                  onClick={close}
                  aria-label={t('plan.close')}
                >
                  <X size={22} />
                </button>
              )}
            </div>
            <textarea
              className={s.memoPad}
              maxLength={4000}
              value={text}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t(onContract ? 'est.memoContractPh' : 'est.memoPh')}
              aria-label={t('est.memoTitle')}
              readOnly={!canEdit}
              // 이미 적힌 메모는 먼저 읽게 두고(자판이 가리지 않게), 빈 메모면 바로 적게
              autoFocus={canEdit && !text}
            />
          </div>
        </div>
      )}
    </>
  );
}
