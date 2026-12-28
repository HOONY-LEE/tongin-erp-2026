import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { api, ApiError, downloadFile } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { exportSummary, type ExportParams } from '../../components/dataAccess/exportSummary';
import {
  Button,
  DatePicker,
  Modal,
  SegmentedControl,
  StatusBadge,
  Textarea,
  useToast,
} from '../../components/ui';
import styles from './SmsExport.module.css';

interface Check {
  count: number;
  needs: ('UNMASK' | 'YEAR')[];
  exempt: boolean;
  xlsxMax: number;
}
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
type Format = 'csv' | 'xlsx';

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * 문자 발송 내역 내보내기 — 파일은 서버가 만든다. 고객명·전화번호는 기본으로 가리고,
 * 가리지 않거나 1년치 이상이면 대표 승인을 받아야 내려받는다(최고 관리자·대표는 승인 없이).
 */
export function SmsExport({
  open,
  onOpenChange,
  scope,
  from,
  to,
  filter,
  q,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: 'mine' | 'all';
  from?: string;
  to?: string;
  /** 화면 필터 값(기간 빼고) JSON */
  filter: string;
  q: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState({ from: '', to: '' });
  const [unmask, setUnmask] = useState(false);
  const [reason, setReason] = useState('');
  const [check, setCheck] = useState<Check | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  const [busy, setBusy] = useState('');

  const fail = useCallback(
    (e: unknown) =>
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') }),
    [toast, t],
  );
  const loadMine = useCallback(
    () =>
      api<Mine[]>('/cs-sms/export/requests')
        .then(setMine)
        .catch(() => undefined),
    [],
  );
  // 열 때마다 화면에서 고른 기간 그대로, 안 골랐으면 최근 한 달
  useEffect(() => {
    if (!open) return;
    setRange({ from: from ?? day(30), to: to ?? day(0) });
    setUnmask(false);
    setReason('');
  }, [open, from, to]);

  // 승인 알림을 눌러 들어왔을 때
  const wanted = params.get('export') === '1';
  useEffect(() => {
    if (!wanted) return;
    onOpenChange(true);
    setParams(
      (p) => {
        p.delete('export');
        return p;
      },
      { replace: true },
    );
  }, [wanted, onOpenChange, setParams]);

  const cond: ExportParams = useMemo(
    () => ({
      scope,
      ...range,
      ...(filter !== '{}' && { f: filter }),
      ...(q.trim() && { q: q.trim().slice(0, 100) }),
      unmask,
    }),
    [scope, range, filter, q, unmask],
  );
  const body = useMemo(
    () => ({ ...cond, needs: undefined, unmask: unmask ? '1' : '0' }),
    [cond, unmask],
  );
  const qs = useMemo(() => {
    const x = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) if (v) x.set(k, String(v));
    return x.toString();
  }, [body]);
  const valid = !!range.from && !!range.to && range.from <= range.to;

  useEffect(() => {
    setCheck(null);
    if (!open || !valid) return;
    let on = true;
    const id = window.setTimeout(() => {
      api<Check>(`/cs-sms/export/check?${qs}`)
        .then((r) => on && setCheck(r))
        .catch((e) => on && fail(e));
    }, 250);
    return () => {
      on = false;
      window.clearTimeout(id);
    };
  }, [open, valid, qs, fail]);

  useEffect(() => {
    if (open) void loadMine();
  }, [open, loadMine]);
  // 승인을 기다리는 동안 — 창을 열어 두면 저절로 바뀐다
  const waiting = mine.some((m) => m.status === 'PENDING');
  useEffect(() => {
    if (!open || !waiting) return;
    const id = window.setInterval(() => void loadMine(), 10_000);
    return () => window.clearInterval(id);
  }, [open, waiting, loadMine]);

  const name = (p: ExportParams, format: Format) =>
    `${t('camp.smsExport')}_${p.from}_${p.to}${p.unmask ? '' : `_${t('dacc.exp.maskedFile')}`}.${format}`;
  const get = async (key: string, path: string, file: string) => {
    setBusy(key);
    try {
      await downloadFile(path, file);
      void loadMine();
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };
  const send = async () => {
    setBusy('send');
    try {
      await api('/cs-sms/export/requests', {
        method: 'POST',
        body: JSON.stringify({ ...body, reason }),
      });
      toast({ type: 'success', title: t('dacc.exp.sent') });
      setReason('');
      await loadMine();
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };
  const cancel = async (id: string) => {
    try {
      await api(`/data-access/requests/${id}/cancel`, { method: 'POST' });
      toast({ type: 'success', title: t('dacc.canceled') });
      await loadMine();
    } catch (e) {
      fail(e);
    }
  };

  const files = (key: string, count: number, max: number, go: (f: Format) => void) => (
    <span className={styles.files}>
      <Button
        size="sm"
        variant="outline"
        disabled={!!busy || !count || count > max}
        title={count > max ? t('dacc.exp.xlsxMax') : undefined}
        loading={busy === `${key}xlsx`}
        onClick={() => go('xlsx')}
      >
        <FileSpreadsheet size={15} color="#107c41" /> {t('dacc.exp.excel')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!!busy || !count}
        loading={busy === `${key}csv`}
        onClick={() => go('csv')}
      >
        <FileText size={15} color="#16a34a" /> CSV
      </Button>
    </span>
  );
  const needs = check?.needs ?? [];
  const max = check?.xlsxMax ?? 100_000;

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t('dacc.exp.title')} size="md">
      <div className={styles.form}>
        <div className={styles.row}>
          <span className={styles.label}>{t('dacc.exp.period')}</span>
          <div className={styles.dates}>
            <DatePicker
              value={range.from}
              max={range.to || day(0)}
              clearable={false}
              aria-label={t('dacc.exp.from')}
              onChange={(v) => setRange((r) => ({ ...r, from: v }))}
            />
            <span>~</span>
            <DatePicker
              value={range.to}
              min={range.from}
              max={day(0)}
              clearable={false}
              aria-label={t('dacc.exp.to')}
              onChange={(v) => setRange((r) => ({ ...r, to: v }))}
            />
          </div>
        </div>
        <div className={styles.row}>
          <span className={styles.label}>{t('dacc.exp.privacy')}</span>
          <SegmentedControl
            value={unmask ? 'open' : 'mask'}
            onChange={(v) => setUnmask(v === 'open')}
            options={[
              { value: 'mask', label: t('dacc.exp.masked') },
              { value: 'open', label: t('dacc.exp.unmasked') },
            ]}
          />
          <p className={styles.hint}>{t(unmask ? 'dacc.exp.openHint' : 'dacc.exp.maskHint')}</p>
        </div>
        <dl className={styles.sum}>
          {exportSummary(t, cond)
            .slice(1, -1)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          <div>
            <dt>{t('dacc.exp.count')}</dt>
            <dd aria-live="polite">
              {check
                ? t(filter.includes('"type"') ? 'dacc.exp.rowsUpTo' : 'dacc.exp.rows', {
                    v0: check.count.toLocaleString(),
                  })
                : valid
                  ? t('dacc.exp.counting')
                  : '-'}
            </dd>
          </div>
        </dl>

        {needs.length > 0 ? (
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
              loading={busy === 'send'}
              disabled={!!busy || reason.trim().length < 2 || !check?.count}
            >
              {t('dacc.exp.ask')}
            </Button>
          </section>
        ) : (
          check &&
          files(
            'now',
            check.count,
            max,
            (f) => void get(`now${f}`, `/cs-sms/export/file?format=${f}&${qs}`, name(cond, f)),
          )
        )}

        {mine.length > 0 && (
          <section className={styles.mine}>
            <b>{t('dacc.exp.mine')}</b>
            {mine.map((m) => {
              const over =
                m.status === 'APPROVED' && !!m.expiresAt && Date.parse(m.expiresAt) <= Date.now();
              const st = over ? 'EXPIRED' : m.status;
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
                      {m.params.from} ~ {m.params.to}
                    </span>
                    <small>
                      {t(m.params.unmask ? 'dacc.exp.unmasked' : 'dacc.exp.masked')} ·{' '}
                      {t('dacc.exp.rows', { v0: m.rowCount.toLocaleString() })}
                      {st === 'APPROVED' &&
                        ` · ${t('dacc.exp.until', { v0: fmtDateTime(m.expiresAt!) })}`}
                    </small>
                    {m.decisionNote && <small>{m.decisionNote}</small>}
                  </div>
                  {st === 'APPROVED' &&
                    files(
                      m.id,
                      m.rowCount,
                      max,
                      (f) =>
                        void get(
                          `${m.id}${f}`,
                          `/cs-sms/export/requests/${m.id}/file?format=${f}`,
                          name(m.params, f),
                        ),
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
        )}
      </div>
    </Modal>
  );
}
