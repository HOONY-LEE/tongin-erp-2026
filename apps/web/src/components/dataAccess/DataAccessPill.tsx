import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, History } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { clearDataNotices, useDataNotice } from '../../lib/dataNotice';
import { fmtDateTime } from '../../lib/dateFormat';
import { Button, Modal, SegmentedControl, Textarea, useToast } from '../ui';
import styles from './DataAccessPill.module.css';

const MINUTES = [20, 40, 60, 120, 240];

interface Me {
  exempt: boolean;
  pending: { id: string; minutes: number; reason: string } | null;
  grantUntil: string | null;
}

/**
 * 1년 지난 데이터 열람 — 늘 떠 있지 않는다.
 *  · 필터·날짜를 1년보다 옛날로 바꿔 볼 때 → 요청 창(모달)을 띄운다
 *  · 요청을 보내 기다리는 중 / 승인받아 열람 중일 때만 작은 안내가 떠 있다
 */
export function DataAccessPill({ path }: { path: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const notice = useDataNotice(path);
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('40');
  const [busy, setBusy] = useState(false);

  const show = !!notice.cutoff || !!notice.grant;
  const load = useCallback(() => {
    void api<Me>('/data-access/me')
      .then(setMe)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (show) load();
  }, [show, load]);
  // 옛날 날짜로 거르면 — 아직 요청이 없을 때만 요청 창을 연다
  useEffect(() => {
    if (!notice.oldAsked || !notice.cutoff) return;
    void api<Me>('/data-access/me')
      .then((m) => {
        setMe(m);
        if (!m.exempt && !m.pending && !m.grantUntil) setOpen(true);
      })
      .catch(() => undefined);
  }, [notice.oldAsked, notice.cutoff]);
  // 기다리는 동안은 30초마다 확인 — 승인되면 '다시 불러오기'
  useEffect(() => {
    if (!me?.pending) return;
    const h = window.setInterval(load, 30_000);
    return () => window.clearInterval(h);
  }, [me?.pending, load]);

  if (!show || me?.exempt) return null;

  const send = async () => {
    setBusy(true);
    try {
      await api('/data-access/requests', {
        method: 'POST',
        body: JSON.stringify({ reason, minutes: Number(minutes), menu: path }),
      });
      toast({ type: 'success', title: t('dacc.sent') });
      setOpen(false);
      setReason('');
      load();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!me?.pending) return;
    try {
      await api(`/data-access/requests/${me.pending.id}/cancel`, { method: 'POST' });
      toast({ type: 'success', title: t('dacc.canceled') });
      load();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    }
  };
  const reload = () => {
    clearDataNotices();
    window.location.reload();
  };

  // 승인됐는데 화면은 아직 1년치 — 다시 불러오면 다 보인다
  const grantedNow = !!me?.grantUntil && !!notice.cutoff;
  // 그냥 1년치만 보는 중이면 안내를 띄우지 않는다(옛날로 거를 때 창이 뜬다)
  const pill = !!notice.grant || grantedNow || !!me?.pending;

  return (
    <>
      {pill && (
        <div className={styles.pill} role="status">
          {notice.grant && !notice.cutoff ? (
            <>
              <Clock size={14} />
              <span>{t('dacc.pillGrant', { v0: fmtDateTime(notice.grant) })}</span>
            </>
          ) : grantedNow ? (
            <>
              <Clock size={14} />
              <span>{t('dacc.pillGranted')}</span>
              <Button size="sm" onClick={reload}>
                {t('dacc.reload')}
              </Button>
            </>
          ) : (
            <>
              <History size={14} />
              <span>{t('dacc.pillCutoff', { v0: notice.cutoff!.slice(0, 10) })}</span>
              {me?.pending ? (
                <>
                  <b className={styles.pending}>{t('dacc.pillPending')}</b>
                  <Button size="sm" variant="ghost" onClick={cancel}>
                    {t('dacc.pillCancel')}
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                  {t('dacc.pillAsk')}
                </Button>
              )}
            </>
          )}
        </div>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t('dacc.reqTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={send} disabled={busy || reason.trim().length < 2}>
              {t('dacc.send')}
            </Button>
          </>
        }
      >
        <div className={styles.form}>
          {notice.cutoff && (
            <p className={styles.hint}>
              <History size={13} /> {t('dacc.pillCutoff', { v0: notice.cutoff.slice(0, 10) })}
            </p>
          )}
          <p className={styles.hint}>{t('dacc.reqHint')}</p>
          <label className={styles.label}>{t('dacc.reason')}</label>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('dacc.reasonPh')}
            rows={3}
            maxLength={500}
          />
          <label className={styles.label}>{t('dacc.minutes')}</label>
          <SegmentedControl
            value={minutes}
            onChange={setMinutes}
            options={MINUTES.map((m) => ({ value: String(m), label: t('dacc.minN', { v0: m }) }))}
          />
        </div>
      </Modal>
    </>
  );
}
