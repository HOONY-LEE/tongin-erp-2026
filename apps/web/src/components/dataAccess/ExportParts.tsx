import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { api, ApiError, downloadFile } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { Button, StatusBadge, Textarea, useToast } from '../ui';
import type { ExportParams } from './exportSummary';
import styles from './export.module.css';

export type ExportFormat = 'csv' | 'xlsx';
export type ExportNeed = 'UNMASK' | 'YEAR';

interface Mine {
  id: string;
  createdAt: string;
  status: string;
  params: ExportParams;
  rowCount: number;
  expiresAt: string | null;
  decisionNote: string | null;
  downloadedAt: string | null;
}

export function useExportFail() {
  const { t } = useTranslation();
  const toast = useToast();
  return useCallback(
    (e: unknown) =>
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') }),
    [toast, t],
  );
}

/** 승인 알림을 눌러 들어오면(?export=1) 내보내기 창을 연다 */
export function useExportLink(on: boolean, open: () => void) {
  const [params, setParams] = useSearchParams();
  const wanted = on && params.get('export') === '1';
  useEffect(() => {
    if (!wanted) return;
    open();
    setParams(
      (p) => {
        p.delete('export');
        return p;
      },
      { replace: true },
    );
  }, [wanted, open, setParams]);
}

/** 이 화면에서 내가 요청한 내보내기 — 기다리는 동안은 저절로 다시 본다 */
export function useMyExports(path: string, open: boolean) {
  const [mine, setMine] = useState<Mine[]>([]);
  const reload = useCallback(
    () =>
      api<Mine[]>(path)
        .then(setMine)
        .catch(() => undefined),
    [path],
  );
  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);
  const waiting = mine.some((m) => m.status === 'PENDING');
  useEffect(() => {
    if (!open || !waiting) return;
    const id = window.setInterval(() => void reload(), 10_000);
    return () => window.clearInterval(id);
  }, [open, waiting, reload]);
  return { mine, reload };
}

/** 엑셀·CSV 단추 */
export function FileButtons({
  count,
  xlsxMax = Infinity,
  disabled,
  onGet,
}: {
  count: number;
  xlsxMax?: number;
  disabled?: boolean;
  onGet: (format: ExportFormat) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const go = async (f: ExportFormat) => {
    setBusy(f);
    try {
      await onGet(f);
    } finally {
      setBusy(null);
    }
  };
  return (
    <span className={styles.files}>
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || !!busy || !count || count > xlsxMax}
        title={count > xlsxMax ? t('dacc.exp.xlsxMax') : undefined}
        loading={busy === 'xlsx'}
        onClick={() => void go('xlsx')}
      >
        <FileSpreadsheet size={15} color="#107c41" /> {t('dacc.exp.excel')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || !!busy || !count}
        loading={busy === 'csv'}
        onClick={() => void go('csv')}
      >
        <FileText size={15} color="#16a34a" /> CSV
      </Button>
    </span>
  );
}

/** 대표 승인이 필요할 때 — 이유와 사유 칸, 요청 단추 */
export function AskApproval({
  needs,
  disabled,
  onAsk,
}: {
  needs: ExportNeed[];
  disabled?: boolean;
  /** 보내기 — 실패하면 던진다 */
  onAsk: (reason: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const fail = useExportFail();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await onAsk(reason);
      toast({ type: 'success', title: t('dacc.exp.sent') });
      setReason('');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={styles.need}>
      <b>
        <ShieldCheck size={16} aria-hidden /> {t('dacc.exp.needTitle')}
      </b>
      <ul>
        {needs.map((n) => (
          <li key={n}>{t(`dacc.exp.need.${n}`)}</li>
        ))}
      </ul>
      <Textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('dacc.exp.reasonPh')}
        aria-label={t('dacc.reason')}
        rows={2}
        maxLength={500}
      />
      <Button
        onClick={() => void send()}
        loading={busy}
        disabled={busy || disabled || reason.trim().length < 2}
      >
        {t('dacc.exp.ask')}
      </Button>
    </section>
  );
}

/** 내 승인 요청 — 대기(취소)·승인(내려받기)·거절 */
export function MyExports({
  mine,
  reload,
  filePath,
  fileName,
  xlsxMax,
}: {
  mine: Mine[];
  reload: () => Promise<unknown>;
  filePath: (id: string) => string;
  fileName: (p: ExportParams) => string;
  xlsxMax?: number;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const fail = useExportFail();
  if (!mine.length) return null;
  const get = async (m: Mine, f: ExportFormat) => {
    try {
      await downloadFile(`${filePath(m.id)}?format=${f}`, `${fileName(m.params)}.${f}`);
    } catch (e) {
      fail(e);
    }
    void reload();
  };
  const cancel = async (id: string) => {
    try {
      await api(`/data-access/requests/${id}/cancel`, { method: 'POST' });
      toast({ type: 'success', title: t('dacc.canceled') });
      await reload();
    } catch (e) {
      fail(e);
    }
  };
  return (
    <section className={styles.mine}>
      <b>{t('dacc.exp.mine')}</b>
      {mine.map((m) => {
        const over =
          m.status === 'APPROVED' && !!m.expiresAt && Date.parse(m.expiresAt) <= Date.now();
        const st = over ? 'EXPIRED' : m.status;
        const range = m.params.from ? `${m.params.from} ~ ${m.params.to}` : '';
        return (
          <div key={m.id} className={styles.item}>
            <div className={styles.itemText}>
              <span>
                <StatusBadge
                  value={st}
                  map={{
                    PENDING: { label: t('dacc.st.PENDING'), color: 'warning' },
                    APPROVED: { label: t('dacc.st.APPROVED'), color: 'success' },
                    REJECTED: { label: t('dacc.st.REJECTED'), color: 'error' },
                    EXPIRED: { label: t('dacc.st.EXPIRED'), color: 'neutral' },
                  }}
                />{' '}
                {[m.params.what, range].filter(Boolean).join(' · ')}
              </span>
              <small>
                {t(m.params.unmask ? 'dacc.exp.open' : 'dacc.exp.hidden')} ·{' '}
                {t('dacc.exp.rows', { v0: m.rowCount.toLocaleString() })}
                {st === 'APPROVED' &&
                  ` · ${t('dacc.exp.until', { v0: fmtDateTime(m.expiresAt!) })}`}
              </small>
              {m.decisionNote && <small>{m.decisionNote}</small>}
            </div>
            {st === 'APPROVED' && (
              <FileButtons count={m.rowCount} xlsxMax={xlsxMax} onGet={(f) => get(m, f)} />
            )}
            {st === 'PENDING' && (
              <Button size="sm" variant="ghost" onClick={() => void cancel(m.id)}>
                {t('dacc.pillCancel')}
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}
