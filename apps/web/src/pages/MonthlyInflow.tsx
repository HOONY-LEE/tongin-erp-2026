import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { usePageHub } from '../lib/pageHub';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import { DataTable, PageHeader, useToast, type Column, type Row } from '../components/ui';

const won = (v: unknown) => (v != null ? Number(v).toLocaleString() : '-');

interface Monthly extends Row {
  month: string;
  count: number;
  total: number;
}

/** 고객 정산 > 월별 입금 — 달마다 들어온 돈 */
export default function MonthlyInflow() {
  const { t } = useTranslation();
  const hub = usePageHub();
  const toast = useToast();
  const [monthly, setMonthly] = useState<Monthly[]>([]);
  const [loading, setLoading] = useState(true);
  const { updatedAt, touch } = useUpdatedAt();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // 최근 달이 위로
      setMonthly((await api<Monthly[]>('/settlements/monthly')).reverse());
      touch();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.loadFailed') });
    } finally {
      setLoading(false);
    }
  }, [toast, t, touch]);
  useEffect(() => {
    void load();
  }, [load]);

  const monthlyCols: Column[] = [
    { title: t('settlement.month'), dataIndex: 'month' },
    { title: t('settlement.count'), numeric: true, render: (r) => String(r.count) },
    { title: t('settlement.inflow'), numeric: true, render: (r) => won(r.total) },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title={hub?.title ?? t('csettle.monthly')}
        footer={hub?.tabs}
        actions={hub?.actions}
        onRefresh={load}
        updatedAt={updatedAt}
      />
      <DataTable columns={monthlyCols} rows={monthly} rowKey="month" loading={loading} />
    </div>
  );
}
