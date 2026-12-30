import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useMenuLabel } from '../lib/menu';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import { Button, DataTable, ListPage, useToast, type Column, type Row } from '../components/ui';
import { BranchTossModal } from '../components/estimate/BranchTossModal';
import styles from './TossCenter.module.css';

interface QueueRow extends Row {
  id: string;
  moveDate: string | null;
  customerName: string;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  rejected: boolean;
}

/**
 * 토스 메뉴 — 토스 권한이 있는 사람. 메뉴는 둘로 나뉜다(배분 순위는 설정 창에서).
 * 견적 토스(/toss): 본사에 있는(자동 배분 안 된) 상담 전 접수 → 본사 플래너 또는 가맹점.
 * 작업 토스(/work-toss): 본사가 상담해 계약금까지 들어온 건 → 가맹점.
 */
export default function TossCenter({ kind }: { kind: 'CONSULT' | 'ESTIMATE' }) {
  const { t } = useTranslation();
  const menuLabel = useMenuLabel();
  const toast = useToast();
  const navigate = useNavigate();
  const { updatedAt, touch } = useUpdatedAt();
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api<QueueRow[]>(`/toss-queue/${kind}`));
      touch();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.loadFailed') });
    } finally {
      setLoading(false);
    }
  }, [kind, toast, t, touch]);
  useEffect(() => {
    void load();
  }, [load]);

  const cols: Column[] = [
    {
      title: t('toss.col.moveDate'),
      dataIndex: 'moveDate',
      width: 120,
      render: (r) => (r.moveDate as string | null) ?? '-',
    },
    {
      title: t('toss.col.customer'),
      dataIndex: 'customerName',
      width: 140,
      render: (r) => (
        <span className={styles.no}>
          {r.customerName as string}
          {(r as QueueRow).rejected && <i>{t('toss.rejectedBack')}</i>}
        </span>
      ),
      exportValue: (r) => r.customerName as string,
    },
    { title: t('toss.col.from'), dataIndex: 'fromAddr', flex: 2, minWidth: 200 },
    { title: t('toss.col.fromDetail'), dataIndex: 'fromAddrDetail', flex: 1, minWidth: 130 },
    { title: t('toss.col.to'), dataIndex: 'toAddr', flex: 2, minWidth: 200 },
    {
      title: '',
      dataIndex: 'action',
      width: 120,
      mask: false,
      render: (r) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="primary" onClick={() => setTarget(r.id as string)}>
            {t('toss.do')}
          </Button>
        </span>
      ),
      exportValue: () => '',
    },
  ];

  return (
    <ListPage
      title={menuLabel(kind === 'CONSULT' ? 'toss' : 'work-toss')}
      onRefresh={load}
      updatedAt={updatedAt}
      fit
    >
      <p className={styles.hint}>
        {kind === 'CONSULT' ? t('toss.queueConsultHint') : t('toss.queueEstimateHint')}
      </p>
      <DataTable
        columns={cols}
        rows={rows}
        loading={loading}
        rowKey="id"
        fit
        onRowClick={(r) => navigate(`/leads/${r.id as string}`)}
      />
      {target && (
        <BranchTossModal
          leadId={target}
          mode={kind === 'CONSULT' ? 'consult' : 'estimate'}
          open
          onClose={() => setTarget(null)}
          onDone={load}
        />
      )}
    </ListPage>
  );
}
