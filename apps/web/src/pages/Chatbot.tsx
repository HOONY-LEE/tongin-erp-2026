import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Phone as PhoneCell } from 'softium-ui/table';
import { api, ApiError } from '../lib/api';
import { fmtDateTime } from '../lib/dateFormat';
import {
  DataTable,
  ListPage,
  SegmentedControl,
  useToast,
  type Column,
  type Row,
} from '../components/ui';
import { ChatSessionModal } from '../components/chatbot/ChatSessionModal';
import styles from '../components/chatbot/chatbot.module.css';

interface ChatRow {
  id: string;
  phone: string | null;
  customerName: string | null;
  customerId: string | null;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string;
  leadNo: string | null;
  callback: boolean;
  fields: Record<string, unknown>;
}

/**
 * 챗봇 상담 — 홈페이지 챗봇 대화 목록(최근 순). 접수 전(연락처 남김)/접수 완료/대화만으로 나눠 보고,
 * 줄을 누르면 대화 전체(말풍선)와 챗봇이 받은 내용을 본다.
 */
export default function Chatbot() {
  const { t } = useTranslation();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const [stage, setStage] = useState<'all' | 'pending' | 'done' | 'chat'>('pending');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<ChatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const openId = sp.get('open');
  const setOpen = useCallback(
    (id: string | null) =>
      setSp(
        (p) => {
          const n = new URLSearchParams(p);
          if (id) n.set('open', id);
          else n.delete('open');
          return n;
        },
        { replace: true },
      ),
    [setSp],
  );
  const close = useCallback(() => setOpen(null), [setOpen]);

  const seq = useRef(0);
  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '200' });
      if (stage !== 'all') qs.set('stage', stage);
      if (q.trim()) qs.set('q', q.trim().slice(0, 50));
      const r = await api<{ rows: ChatRow[] }>(`/chat-sessions?${qs}`);
      if (my === seq.current) setRows(r.rows);
    } catch (e) {
      if (my === seq.current)
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('bot.loadFailed') });
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [stage, q, toast, t]);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(id);
  }, [load]);

  const summary = (f: Record<string, unknown>) =>
    ['moveDate', 'fromAddr', 'toAddr']
      .map((k) => f?.[k])
      .filter((v) => typeof v === 'string' && v)
      .join(' · ');

  const columns: Column[] = [
    {
      title: t('bot.col.at'),
      dataIndex: 'lastMessageAt',
      render: (r) => fmtDateTime((r.lastMessageAt ?? r.createdAt) as string),
      width: 130,
    },
    {
      title: t('bot.col.name'),
      dataIndex: 'customerName',
      render: (r) => (r.customerName as string | null) ?? '-',
      width: 100,
    },
    {
      title: t('bot.col.phone'),
      dataIndex: 'phone',
      render: (r) => (r.phone ? <PhoneCell value={r.phone as string} link={false} /> : '-'),
      width: 140,
    },
    { title: t('bot.col.count'), dataIndex: 'messageCount', width: 70 },
    {
      title: t('bot.col.fields'),
      render: (r) => (
        <span className={styles.fieldsCell}>
          {summary(r.fields as Record<string, unknown>) || '-'}
        </span>
      ),
      flex: 1,
      minWidth: 200,
    },
    {
      title: t('bot.col.result'),
      render: (r) =>
        r.leadNo ? (
          <span className={styles.chipLead}>{t('bot.lead', { v0: r.leadNo as string })}</span>
        ) : r.callback ? (
          <span className={styles.chipCallback}>{t('bot.callback')}</span>
        ) : r.phone ? (
          <span className={styles.chipCallback}>{t('bot.pending')}</span>
        ) : (
          <span className={styles.chipNone}>-</span>
        ),
      width: 150,
      mask: false,
    },
  ];

  return (
    <ListPage fit title={t('bot.title')} subtitle={t('bot.sub')}>
      <DataTable
        tabs={
          <SegmentedControl
            value={stage}
            onChange={(x) => setStage(x as 'all' | 'pending' | 'done' | 'chat')}
            options={[
              { value: 'pending', label: t('bot.stPending') },
              { value: 'done', label: t('bot.stDone') },
              { value: 'chat', label: t('bot.stChat') },
              { value: 'all', label: t('bot.all') },
            ]}
          />
        }
        fit
        pageSize={20}
        columns={columns}
        onSearch={setQ}
        rows={rows as unknown as Row[]}
        loading={loading}
        onRowClick={(r) => setOpen(r.id as string)}
        exportable
        exportFileName={t('bot.export')}
        customerExport={{ title: t('bot.title'), date: 'createdAt' }}
      />
      <ChatSessionModal id={openId} onClose={close} />
    </ListPage>
  );
}
