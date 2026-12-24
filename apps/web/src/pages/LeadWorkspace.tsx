import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { Badge, Button, PageHeader, PageSkeleton } from '../components/ui';
import { LegacyRecord } from '../components/lead/LegacyRecord';
import { LEAD_STATUS } from '../lib/leadCodes';
import { fs } from '../lib/fontScale';
import { formatPhone } from '../lib/phone';
import EstimateDetail from './EstimateDetail';

/**
 * 접수 상세 — 접수와 견적을 한 화면으로. 그 접수의 견적을 열고, 없으면 바로 만들어서 연다.
 * (접수 정보는 견적의 1. 기본정보에, 진행은 위 진행 줄에 모여 있다)
 * 옛 CS에서 끝난 접수는 견적이 없을 수 있다 — 그때는 빈 견적을 만들지 않고 옛 기록만 보여 준다.
 */
export default function LeadWorkspace() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [opened, setOpened] = useState<{ estimateId: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setOpened(null);
    setError(null);
    api<{ estimateId: string | null }>(`/estimates/for-lead/${id}`, { method: 'POST' })
      .then((r) => alive && setOpened(r))
      .catch(
        (e) => alive && setError(e instanceof ApiError ? e.message : t('misc.leadOpenFailed')),
      );
    return () => {
      alive = false;
    };
  }, [id, t]);

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--ark-color-text-secondary)' }}>
        {error}
      </div>
    );
  }
  if (!opened) {
    return (
      <div style={{ padding: 4 }}>
        <PageSkeleton />
      </div>
    );
  }
  if (!opened.estimateId) {
    return <OldLead key={id} leadId={id!} onOpened={(estimateId) => setOpened({ estimateId })} />;
  }
  return <EstimateDetail key={opened.estimateId} estimateId={opened.estimateId} />;
}

interface OldCase {
  leadNo: string | null;
  status: string;
  moveDate: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  cancelKind: string | null;
  cancelReason: string | null;
  customer: { name: string; phonePrimary: string | null } | null;
  orgUnit: { name: string } | null;
}

/** 견적이 없는 옛 접수 — 접수 요약과 옛 CS 기록 */
function OldLead({ leadId, onOpened }: { leadId: string; onOpened: (id: string) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const [lead, setLead] = useState<OldCase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) =>
    setError(e instanceof ApiError ? e.message : t('misc.leadOpenFailed'));
  useEffect(() => {
    let alive = true;
    api<OldCase>(`/leads/${leadId}/case`)
      .then((r) => alive && setLead(r))
      .catch((e) => alive && fail(e));
    return () => {
      alive = false;
    };
  }, [leadId]);

  const write = async () => {
    setBusy(true);
    try {
      const r = await api<{ estimateId: string }>(`/estimates/for-lead/${leadId}?create=1`, {
        method: 'POST',
      });
      onOpened(r.estimateId);
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  if (!lead) return error ? <p>{error}</p> : <PageSkeleton />;
  const addr = (a: string | null, d: string | null) => [a, d].filter(Boolean).join(' ') || '-';
  const rows: [string, string][] = [
    [t('cc.exist.date'), lead.moveDate?.slice(0, 10) ?? '-'],
    [t('cc.exist.owner'), lead.orgUnit?.name ?? '-'],
    [t('cc.exist.from'), addr(lead.fromAddr, lead.fromAddrDetail)],
    [t('cc.exist.to'), addr(lead.toAddr, lead.toAddrDetail)],
    ...(lead.cancelKind || lead.cancelReason
      ? [
          [
            t('est.cancelLead'),
            // 옛 CS에 이름이 없는 사유 번호(99 등)는 뺀다
            [lead.cancelKind, lead.cancelReason].filter((v) => v && !/^\d+$/.test(v)).join(' · ') ||
              '-',
          ] as [string, string],
        ]
      : []),
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title={lead.leadNo ?? ''}
        breadcrumbs={[{ label: t('nav.leads'), onClick: () => navigate('/leads') }]}
        tags={
          <>
            <Badge variant="outline" color="neutral">
              {LEAD_STATUS[lead.status]?.label ?? lead.status}
            </Badge>
            {lead.customer && (
              <Badge variant="subtle" color="neutral">
                {lead.customer.name}
                {lead.customer.phonePrimary ? ` · ${formatPhone(lead.customer.phonePrimary)}` : ''}
              </Badge>
            )}
          </>
        }
        actions={
          can('ESTIMATE.CREATE') ? (
            <Button variant="secondary" disabled={busy} onClick={() => void write()}>
              {t('oldcs.openEstimate')}
            </Button>
          ) : undefined
        }
      />
      {error && <p style={{ margin: 0 }}>{error}</p>}
      <p style={{ margin: 0, color: 'var(--ark-color-text-secondary)', fontSize: fs(13) }}>
        {t('oldcs.noEstimate')}
      </p>
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 12,
          margin: 0,
          fontSize: fs(13),
        }}
      >
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt style={{ color: 'var(--ark-color-text-secondary)' }}>{k}</dt>
            <dd style={{ margin: '2px 0 0' }}>{v}</dd>
          </div>
        ))}
      </dl>
      <LegacyRecord leadId={leadId} />
    </div>
  );
}
