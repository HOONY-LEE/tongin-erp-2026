import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { formatPhone } from '../../lib/phone';
import { Button, Modal, Spinner, useToast } from '../ui';
import styles from './estimate.module.css';

interface Preview {
  to: string | null;
  message: string;
  problems: string[];
  smsVendor: string | null;
}

/** 접수결과 링크 문자 — 고객이 링크에서 이사일·주소를 직접 고친다(계약 전까지) */
export function ResultLinkModal({
  leadId,
  open,
  onClose,
}: {
  leadId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [pv, setPv] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPv(null);
    api<Preview>(`/leads/${leadId}/result-link`)
      .then(setPv)
      .catch((e) => {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('rlink.sentNot') });
        onClose();
      });
  }, [open, leadId]);

  const send = async () => {
    setBusy(true);
    try {
      const r = await api<{ ok: boolean; reason: string | null }>(`/leads/${leadId}/result-link`, {
        method: 'POST',
      });
      if (r.ok) {
        toast({ type: 'success', title: t('rlink.sent') });
        onClose();
      } else toast({ type: 'error', title: r.reason ?? t('rlink.sentNot') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('rlink.sentNot') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('rlink.sendTitle')}
      description={t('rlink.sendDesc')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('rlink.close')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!pv || pv.problems.length > 0}
            onClick={() => void send()}
          >
            {t('rlink.sendBtn')}
          </Button>
        </>
      }
    >
      {!pv ? (
        <Spinner />
      ) : (
        <div className={styles.resultLink}>
          <div>
            {t('rlink.sendTo')} <b>{pv.to ? formatPhone(pv.to) : '-'}</b>
            {!pv.smsVendor && <small> · {t('rlink.testMode')}</small>}
          </div>
          {pv.problems.map((p) => (
            <p key={p} className={styles.resultLinkProblem}>
              {p}
            </p>
          ))}
          <pre>{pv.message}</pre>
        </div>
      )}
    </Modal>
  );
}
