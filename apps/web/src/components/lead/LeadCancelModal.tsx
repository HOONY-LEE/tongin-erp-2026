import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { formatPhone } from '../../lib/phone';
import { codeLabel } from '../../i18n';
import { Button, Modal, Select, Textarea, useToast } from '../ui';
import styles from './LeadCancel.module.css';

const CANCEL_KINDS = ['중복 접수', '고객 취소', '이사일 마감', '타사 계약', '연락 불가', '기타'];

export interface CancelTarget {
  id: string;
  leadNo?: string | null;
  customerName?: string | null;
  phone?: string | null;
  createdAt?: string | null;
  fromAddr?: string | null;
  /** 중복 접수로 표시된 건 — 취소 형태를 '중복 접수'로 미리 고른다 */
  duplicate?: boolean;
  /** 계약까지 간 건 — 계약·입금 요청도 같이 취소된다고 알린다 */
  contracted?: boolean;
}

/** 접수 취소 확인 창 — 누구의 접수인지 다시 보여 주고 형태를 고르게 한다(접수 목록·접수 상세 공통) */
export function LeadCancelModal({
  target,
  onClose,
  onDone,
}: {
  target: CancelTarget | null;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [kind, setKind] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const id = target?.id;
  const duplicate = target?.duplicate;
  useEffect(() => {
    setKind(duplicate ? '중복 접수' : '');
    setReason('');
  }, [id, duplicate]);

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const r = await api<{ refundDue?: number }>(`/leads/${target.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ kind, reason: reason.trim() || undefined }),
      });
      // 이미 받은 돈이 있으면 환불을 챙기라고 알린다(계약·입금 대기·작업은 같이 취소된다)
      toast({
        type: r.refundDue ? 'warning' : 'success',
        title: r.refundDue
          ? `${t('est.canceled')} — ${t('est.canceledRefund', { v0: r.refundDue.toLocaleString() })}`
          : t('est.canceled'),
      });
      onClose();
      await onDone();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  const info: [string, string][] = target
    ? (
        [
          [t('leads.col.no'), target.leadNo],
          [t('leads.col.phone'), target.phone ? formatPhone(target.phone) : null],
          [t('leads.col.at'), target.createdAt ? fmtDateTime(target.createdAt) : null],
          [t('leads.col.from'), target.fromAddr],
        ] as [string, string | null | undefined][]
      ).filter((x): x is [string, string] => !!x[1])
    : [];
  return (
    <Modal
      open={!!target}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t('est.cancelLead')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('leads.cancel.keep')}
          </Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={!kind || (kind === '기타' && !reason.trim())}
            onClick={submit}
          >
            {t('leads.cancel.confirm')}
          </Button>
        </>
      }
    >
      <p className={styles.ask}>
        {t('leads.cancel.ask', { v0: target?.customerName || t('leads.customerFallback') })}
      </p>
      <dl className={styles.info}>
        {info.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {target?.contracted && <p className={styles.warn}>{t('leads.cancel.contracted')}</p>}
      <div className={styles.field}>
        <span>{t('est.cancelKind')}</span>
        <Select
          aria-label={t('est.cancelKind')}
          value={kind}
          onValueChange={setKind}
          placeholder={t('leads.cancel.pick')}
          options={CANCEL_KINDS.map((k) => ({ value: k, label: codeLabel('reason', k) }))}
        />
      </div>
      <div className={styles.field}>
        <span>{t(kind === '기타' ? 'leads.cancel.memoRequired' : 'leads.cancel.memo')}</span>
        <Textarea
          rows={2}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <p className={styles.note}>{t('leads.cancel.note')}</p>
    </Modal>
  );
}
