import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { FileSignature } from 'lucide-react';
import { formatPhone } from '../lib/phone';
import { EmployeeChip } from '../components/ui/EmployeeChip';
import { api, ApiError } from '../lib/api';
import { usePageHub } from '../lib/pageHub';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import {
  DataTable,
  PageHeader,
  SegmentedControl,
  useToast,
  type Column,
  type Row,
} from '../components/ui';

const won = (v: unknown) => (v != null ? Number(v).toLocaleString() : '-');

interface Receivable extends Row {
  customerId: string;
  customerNo: string | null;
  customerName: string;
  phone: string | null;
  contracts: { id: string; contractNo: string }[];
  owner: { id: string; name: string } | null;
  contractCount: number;
  billed: number;
  paid: number;
  outstanding: number;
}

/** 고객 정산 > 미수금 — 고객별 청구액·입금액·미수금 */
export default function Receivables() {
  const { t } = useTranslation();
  const hub = usePageHub();
  const navigate = useNavigate();
  const toast = useToast();
  const [recv, setRecv] = useState<Receivable[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyOut, setOnlyOut] = useState(true);
  const { updatedAt, touch } = useUpdatedAt();
  // 미수금만/전체를 빨리 바꿔도 늦게 온 앞선 응답이 덮지 않게
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const data = await api<Receivable[]>(`/settlements/receivables?onlyOutstanding=${onlyOut}`);
      if (my !== seq.current) return;
      setRecv(data);
      touch();
    } catch (e) {
      if (my === seq.current)
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.loadFailed') });
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [onlyOut, toast, t, touch]);
  useEffect(() => {
    void load();
  }, [load]);

  // 표가 왼쪽에 몰리지 않게 칸마다 너비를 주고, 고객 ID·전화·계약서·담당자를 함께 보인다
  const recvCols: Column[] = [
    {
      title: t('settlement.customerNo'),
      dataIndex: 'customerNo',
      width: 130,
      render: (r) => <span className="id-mono">{r.customerNo ? String(r.customerNo) : '-'}</span>,
    },
    { title: t('settlement.customer'), dataIndex: 'customerName', width: 120 },
    {
      title: t('settlement.phone'),
      dataIndex: 'phone',
      width: 155,
      render: (r) => (r.phone ? formatPhone(String(r.phone)) : '-'),
    },
    {
      title: t('settlement.contractDocs'),
      minWidth: 225,
      flex: 1,
      exportValue: (r) => (r as Receivable).contracts.map((c) => c.contractNo).join(', ') || null,
      // 최근 계약서 바로 가기 — 여러 건이면 '외 n건'
      render: (r) => {
        const list = (r as Receivable).contracts;
        if (!list.length) return '-';
        const [first, ...rest] = list;
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <button
              type="button"
              title={t('pay.openContract')}
              onClick={() => navigate(`/contracts/${first.id}`)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: 0,
                border: 0,
                background: 'none',
                color: 'var(--ark-color-info-600, #2563eb)',
                cursor: 'pointer',
                font: 'inherit',
                whiteSpace: 'nowrap',
              }}
            >
              <FileSignature size={14} aria-hidden />
              <span style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}>
                {first.contractNo}
              </span>
            </button>
            {rest.length > 0 && (
              <span style={{ color: 'var(--ark-color-text-secondary)', whiteSpace: 'nowrap' }}>
                {t('settlement.moreN', { v0: rest.length })}
              </span>
            )}
          </span>
        );
      },
    },
    {
      title: t('settlement.owner'),
      width: 120,
      exportValue: (r) => (r as Receivable).owner?.name ?? null,
      render: (r) => {
        const o = (r as Receivable).owner;
        return o ? <EmployeeChip emp={o} /> : '-';
      },
    },
    {
      title: t('settlement.contracts'),
      numeric: true,
      width: 75,
      render: (r) => String(r.contractCount),
    },
    { title: t('settlement.billed'), numeric: true, width: 130, render: (r) => won(r.billed) },
    { title: t('settlement.paid'), numeric: true, width: 130, render: (r) => won(r.paid) },
    {
      title: t('settlement.outstanding'),
      numeric: true,
      width: 130,
      render: (r) => <b style={{ color: 'var(--ark-color-text-danger)' }}>{won(r.outstanding)}</b>,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title={hub?.title ?? t('csettle.receivables')}
        footer={hub?.tabs}
        actions={hub?.actions}
        onRefresh={load}
        updatedAt={updatedAt}
      />
      <DataTable
        columns={recvCols}
        rows={recv}
        rowKey="customerId"
        loading={loading}
        viewSwitch={
          <SegmentedControl
            value={onlyOut ? 'out' : 'all'}
            onChange={(v) => setOnlyOut(v === 'out')}
            options={[
              { value: 'out', label: t('settlement.onlyOutstanding') },
              { value: 'all', label: t('settlement.showAll').replace(t('misc.viewSuffix'), '') },
            ]}
          />
        }
      />
    </div>
  );
}
