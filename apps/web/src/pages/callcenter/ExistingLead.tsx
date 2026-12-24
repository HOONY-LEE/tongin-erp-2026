import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SquareArrowOutUpRight, FilePlus2 } from 'lucide-react';
import { Button, Skeleton, useToast } from '../../components/ui';
import { api } from '../../lib/api';
import { openPopout } from '../../lib/popout';
import { LEAD_STATUS, SERVICE_LINES, codeLabel } from '../../lib/leadCodes';
import { LegacyRecord } from '../../components/lead/LegacyRecord';
import styles from '../callcenter.module.css';

interface CaseLead {
  id: string;
  leadNo: string | null;
  status: string;
  serviceLine: string | null;
  moveDate: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  customerRequest: string | null;
  orgUnit: { name: string } | null;
  plannerEmp: { name: string } | null;
  partner: { name: string } | null;
  estimates: { estimateNo: string | null; status: string; totalAmount: number | string | null }[];
  contracts: { contractNo: string | null; status: string; totalAmount: number | string | null }[];
}

// 금액은 서버에서 문자열(Decimal)로 올 수 있다
const won = (n: number | string | null | undefined) =>
  n == null || n === '' ? '' : `${Number(n).toLocaleString()}원`;
const addr = (a: string | null, d: string | null) => [a, d].filter(Boolean).join(' ');

/**
 * 상담 콘솔 — 이미 접수한 고객이 다시 전화했을 때, 입력 칸 대신 진행 중인 접수 내용을 보여 준다.
 * 날짜·주소 같은 수정 요청은 [접수 상세 새 창으로]에서 바로 고친다. 새 접수가 필요하면 [새 접수로 입력].
 */
export function ExistingLead({
  leadId,
  onNewIntake,
  linkOnEnd,
}: {
  leadId: string;
  onNewIntake?: () => void;
  /** 상담을 마치면 이 콜을 이 접수에 잇는다(안내 한 줄) */
  linkOnEnd?: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [lead, setLead] = useState<CaseLead | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setLead(null);
    setFailed(false);
    const load = () =>
      api<CaseLead>(`/leads/${leadId}/case`)
        .then((r) => alive && setLead(r))
        .catch(() => alive && setFailed(true));
    void load();
    // 새 창에서 고치고 돌아오면 다시 읽는다
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [leadId]);

  const est = lead?.estimates.at(-1);
  const ct = lead?.contracts.filter((c) => c.status !== 'CANCELED').at(-1);
  const rows: [string, string][] = lead
    ? [
        [
          t('cc.exist.product'),
          lead.partner?.name ?? codeLabel(SERVICE_LINES, lead.serviceLine) ?? '',
        ],
        [t('cc.exist.date'), lead.moveDate?.slice(0, 10) ?? ''],
        [
          t('cc.exist.owner'),
          [lead.orgUnit?.name, lead.plannerEmp?.name].filter(Boolean).join(' · '),
        ],
        [t('cc.exist.from'), addr(lead.fromAddr, lead.fromAddrDetail)],
        [t('cc.exist.to'), addr(lead.toAddr, lead.toAddrDetail)],
        [
          t('cc.exist.estimate'),
          est ? [est.estimateNo, won(est.totalAmount)].filter(Boolean).join(' · ') : '',
        ],
        [
          t('cc.exist.contract'),
          ct ? [ct.contractNo, won(ct.totalAmount)].filter(Boolean).join(' · ') : '',
        ],
      ]
    : [];

  return (
    <div className={styles.existLead}>
      <div className={styles.existHead}>
        <b>{t('cc.exist.title')}</b>
        {lead && (
          <>
            <span className={styles.existNo}>{lead.leadNo}</span>
            <span className={styles.statePill}>
              {LEAD_STATUS[lead.status]?.label ?? lead.status}
            </span>
          </>
        )}
        <span className={styles.existActions}>
          {onNewIntake && (
            <Button variant="ghost" size="sm" onClick={onNewIntake}>
              <FilePlus2 size={14} /> {t('cc.exist.newIntake')}
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (!openPopout(`/leads/${leadId}`))
                toast({ type: 'error', title: t('ui.popupBlocked') });
            }}
          >
            <SquareArrowOutUpRight size={14} /> {t('cc.exist.openNew')}
          </Button>
        </span>
      </div>
      <p className={styles.existHint}>
        {t('cc.exist.hint')}
        {linkOnEnd ? ` ${t('cc.exist.linkOnEnd')}` : ''}
      </p>
      {failed ? (
        <p className={styles.existHint}>{t('cc.exist.loadFailed')}</p>
      ) : !lead ? (
        <Skeleton height={160} radius={8} />
      ) : (
        <>
          <dl className={styles.existGrid}>
            {rows.map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val || t('cc.exist.none')}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.existReq}>
            <span>{t('cc.exist.request')}</span>
            <p>{lead.customerRequest || t('cc.exist.none')}</p>
          </div>
          <LegacyRecord leadId={leadId} />
        </>
      )}
    </div>
  );
}
