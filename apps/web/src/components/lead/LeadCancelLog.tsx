import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { codeLabel } from '../../i18n';
import { DataTable, Modal, SegmentedControl, useToast, type Column, type Row } from '../ui';
import { sourceText } from './LeadSource';
import styles from './LeadCancel.module.css';

/** 접수 취소·접수경로 변경 기록 — 누가·언제·어떤 고객의 접수를 어떻게 바꿨는지 */
export function LeadCancelLog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'cancel' | 'source'>('cancel');
  useEffect(() => {
    if (!open) return;
    let live = true;
    const id = window.setTimeout(() => {
      setLoading(true);
      api<Row[]>(`/leads/${tab}-log${q.trim() ? `?${new URLSearchParams({ q: q.trim() })}` : ''}`)
        .then((r) => live && setRows(r))
        .catch(
          (e) =>
            live &&
            toast({
              type: 'error',
              title: e instanceof ApiError ? e.message : t('common.loadFailed'),
            }),
        )
        .finally(() => live && setLoading(false));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [open, q, tab, toast, t]);

  const text = (v: unknown) => (v ? String(v) : '-');
  const columns: Column[] = [
    {
      title: t(tab === 'cancel' ? 'leads.log.at' : 'leads.log.changedAt'),
      width: 176,
      render: (r) => fmtDateTime(r.at),
    },
    {
      title: t(tab === 'cancel' ? 'leads.log.by' : 'leads.log.changedBy'),
      width: 110,
      mask: false,
      render: (r) => <span title={(r.byOrg as string) || undefined}>{text(r.byName)}</span>,
    },
    { title: t('leads.col.customer'), width: 110, render: (r) => <b>{text(r.customerName)}</b> },
    { title: t('leads.col.no'), width: 150, render: (r) => text(r.leadNo) },
    {
      // 형태와 메모를 한 칸에 — 창 폭 안에서 옆으로 밀지 않고 다 보이게
      title: t(tab === 'cancel' ? 'est.cancelKind' : 'leads.log.change'),
      flex: 1,
      minWidth: 130,
      render: (r) => {
        if (tab === 'source') {
          const c = `${sourceText(r.from as string | null, r.fromLegacy as string | null)} → ${sourceText(r.to as string | null)}`;
          return <span title={c}>{c}</span>;
        }
        const v = [r.kind ? codeLabel('reason', String(r.kind)) : null, r.reason]
          .filter(Boolean)
          .join(' · ');
        return <span title={v}>{v || '-'}</span>;
      },
    },
  ];
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={t('leads.log.title')} size="lg">
      <div className="lead-cancel-log">
        <div className={styles.logTabs}>
          <SegmentedControl
            value={tab}
            onChange={(v) => {
              setRows([]);
              setTab(v as 'cancel' | 'source');
            }}
            options={[
              { value: 'cancel', label: t('leads.log.cancelTab') },
              { value: 'source', label: t('leads.log.sourceTab') },
            ]}
          />
        </div>
        <DataTable
          key={tab}
          columns={columns}
          rows={rows}
          loading={loading}
          onSearch={setQ}
          pageSize={10}
          onRowClick={(r) => {
            if (!r.leadId) return;
            onClose();
            navigate(`/leads/${r.leadId as string}`);
          }}
        />
      </div>
    </Modal>
  );
}
