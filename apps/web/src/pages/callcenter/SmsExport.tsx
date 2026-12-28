import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, downloadFile } from '../../lib/api';
import { exportSummary, type ExportParams } from '../../components/dataAccess/exportSummary';
import {
  AskApproval,
  FileButtons,
  MyExports,
  useExportFail,
  useExportLink,
  useMyExports,
  type ExportNeed,
} from '../../components/dataAccess/ExportParts';
import { DatePicker, Modal, SegmentedControl } from '../../components/ui';
import styles from '../../components/dataAccess/export.module.css';

interface Check {
  count: number;
  needs: ExportNeed[];
  exempt: boolean;
  xlsxMax: number;
}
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
  const fail = useExportFail();
  const [range, setRange] = useState({ from: '', to: '' });
  const [unmask, setUnmask] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const { mine, reload } = useMyExports('/cs-sms/export/requests', open);
  // 열 때마다 화면에서 고른 기간 그대로, 안 골랐으면 최근 한 달
  useEffect(() => {
    if (!open) return;
    setRange({ from: from ?? day(30), to: to ?? day(0) });
    setUnmask(false);
  }, [open, from, to]);

  const show = useCallback(() => onOpenChange(true), [onOpenChange]);
  useExportLink(true, show);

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

  const name = (p: ExportParams) =>
    `${t('camp.smsExport')}_${p.from}_${p.to}${p.unmask ? '' : `_${t('dacc.exp.maskedFile')}`}`;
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
          <AskApproval
            needs={needs}
            disabled={!check?.count}
            onAsk={async (reason) => {
              await api('/cs-sms/export/requests', {
                method: 'POST',
                body: JSON.stringify({ ...body, reason }),
              });
              await reload();
            }}
          />
        ) : (
          check && (
            <FileButtons
              count={check.count}
              xlsxMax={max}
              onGet={async (f) => {
                try {
                  await downloadFile(`/cs-sms/export/file?format=${f}&${qs}`, `${name(cond)}.${f}`);
                } catch (e) {
                  fail(e);
                }
              }}
            />
          )
        )}
        <MyExports
          mine={mine}
          reload={reload}
          filePath={(id) => `/cs-sms/export/requests/${id}/file`}
          fileName={name}
          xlsxMax={max}
        />
      </div>
    </Modal>
  );
}
