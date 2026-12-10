import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { formatPhone } from '../../lib/phone';
import { Modal, Skeleton } from '../ui';
import styles from './chatbot.module.css';

export interface ChatDetail {
  id: string;
  externalId: string;
  phone: string | null;
  customerName: string | null;
  customerId: string | null;
  consent: boolean;
  consentAt: string | null;
  fields: Record<string, unknown>;
  leadId: string | null;
  leadNo: string | null;
  csCallId: string | null;
  createdAt: string;
  messages: { id: string; role: string; text: string; at: string }[];
}

const FIELD_ORDER = ['moveType', 'moveDate', 'fromAddr', 'toAddr', 'rooms', 'note'];

/** 챗봇 대화 한 건 — 말풍선(고객 오른쪽·챗봇 왼쪽) + 챗봇이 받은 내용 + 접수·고객 바로가기 */
export function ChatSessionModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const tx = t as unknown as (k: string, o?: Record<string, unknown>) => string;
  const navigate = useNavigate();
  const [d, setD] = useState<ChatDetail | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setD(null);
    api<ChatDetail>(`/chat-sessions/${id}`)
      .then((r) => alive && setD(r))
      .catch(() => alive && onClose());
    return () => {
      alive = false;
    };
  }, [id, onClose]);

  const fields = d
    ? Object.entries(d.fields ?? {})
        .filter(([, v]) => v !== null && v !== '' && typeof v !== 'object')
        .sort(([a], [b]) => (FIELD_ORDER.indexOf(a) + 1 || 99) - (FIELD_ORDER.indexOf(b) + 1 || 99))
    : [];
  const fieldLabel = (k: string) => (FIELD_ORDER.includes(k) ? tx(`bot.f.${k}`) : k);
  const fieldValue = (k: string, v: unknown) =>
    k === 'moveType' && (v === 'HOME' || v === 'OFFICE') ? tx(`bot.moveType.${v}`) : String(v);

  return (
    <Modal
      open={!!id}
      onOpenChange={(o) => !o && onClose()}
      title={
        d
          ? `${d.customerName ?? t('bot.col.name')} · ${d.phone ? formatPhone(d.phone) : t('bot.noContact')}`
          : t('bot.title')
      }
      size="lg"
    >
      {!d ? (
        <div className={styles.skel}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={40} radius={10} />
          ))}
        </div>
      ) : (
        <div className={styles.detail}>
          <div className={styles.chat}>
            {d.messages.length ? (
              d.messages.map((m) => (
                <div key={m.id} className={`${styles.msg} ${styles[`r_${m.role}`] ?? ''}`}>
                  <span className={styles.who}>
                    {tx(`bot.role.${m.role}`)} · {fmtDateTime(m.at)}
                  </span>
                  <p className={styles.bubble}>{m.text}</p>
                </div>
              ))
            ) : (
              <p className={styles.empty}>{t('bot.empty')}</p>
            )}
          </div>
          <aside className={styles.side}>
            <dl className={styles.info}>
              <dt>{t('bot.started')}</dt>
              <dd>{fmtDateTime(d.createdAt)}</dd>
              <dt>{t('bot.consent')}</dt>
              <dd>
                {d.consent
                  ? t('bot.consentYes', { v0: d.consentAt ? fmtDateTime(d.consentAt) : '' })
                  : t('bot.consentNo')}
              </dd>
              <dt>{t('bot.col.result')}</dt>
              <dd>
                {d.leadNo
                  ? t('bot.lead', { v0: d.leadNo })
                  : d.csCallId
                    ? t('bot.callback')
                    : d.phone
                      ? t('bot.pending')
                      : t('bot.none')}
              </dd>
            </dl>
            {fields.length > 0 && (
              <>
                <b className={styles.sideTitle}>{t('bot.fieldsTitle')}</b>
                <dl className={styles.info}>
                  {fields.map(([k, v]) => (
                    <div key={k} className={styles.pair}>
                      <dt>{fieldLabel(k)}</dt>
                      <dd>{fieldValue(k, v)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            <div className={styles.links}>
              {d.leadId && (
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={() => navigate(`/leads/${d.leadId}`)}
                >
                  {t('bot.openLead')}
                </button>
              )}
              {d.customerId && (
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={() => navigate(`/customers?detail=${d.customerId}`)}
                >
                  {t('bot.openCustomer')}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </Modal>
  );
}
