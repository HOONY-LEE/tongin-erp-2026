import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { Checkbox, Modal, SegmentedControl } from '../ui';
import {
  AskApproval,
  FileButtons,
  MyExports,
  useMyExports,
  type ExportFormat,
  type ExportNeed,
} from './ExportParts';
import type { ExportParams } from './exportSummary';
import styles from './export.module.css';

/** 표에서 뽑은 내보내기 내용 — from·to는 줄들의 날짜 범위 */
export interface TableData {
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  from?: string;
  to?: string;
}
const YEAR = 365;
const DAY = 86_400_000;

/**
 * 고객 정보가 든 표 내보내기 — 고객명·전화번호는 기본으로 가린다.
 * 가리지 않거나 1년치 이상이면 대표 승인: 지금 표 내용을 서버에 맡기고, 승인되면 바로 그 내용만 내려받는다.
 * 최고 관리자·대표는 승인 없이.
 */
export function TableExport({
  open,
  onOpenChange,
  title,
  hasAddress,
  read,
  save,
  onScreenMask,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hasAddress: boolean;
  read: (o: { unmask: boolean; address: boolean }) => TableData;
  save: (
    o: { unmask: boolean; address: boolean },
    format: ExportFormat,
    fileName: string,
    rowCount: number,
  ) => void;
  /** 화면 표에서도 가리기 */
  onScreenMask: (on: boolean, address: boolean) => void;
}) {
  const { t } = useTranslation();
  const menu = window.location.pathname;
  const [unmask, setUnmask] = useState(false);
  const [address, setAddress] = useState(false);
  const [screen, setScreen] = useState(false);
  // 확인되기 전에는 승인이 필요한 사람으로 본다
  const [exempt, setExempt] = useState(false);
  const { mine, reload } = useMyExports(
    `/data-access/exports?menu=${encodeURIComponent(menu)}`,
    open,
  );
  useEffect(() => {
    if (!open) return;
    setUnmask(false);
    api<{ exempt: boolean }>('/data-access/me')
      .then((r) => setExempt(r.exempt))
      .catch(() => setExempt(false));
  }, [open]);

  const info = useMemo(
    () => (open ? read({ unmask: false, address: false }) : null),
    // 창을 연 때의 표 — 여는 동안 표가 바뀌면 내려받을 때 다시 읽는다
    [open, read],
  );
  if (!info) return null;
  const count = info.rows.length;
  const old =
    !!info.from &&
    !!info.to &&
    ((Date.parse(info.to) - Date.parse(info.from)) / DAY + 1 >= YEAR ||
      (Date.now() - Date.parse(info.from)) / DAY >= YEAR);
  const needs: ExportNeed[] = exempt
    ? []
    : [...(unmask ? (['UNMASK'] as const) : []), ...(old ? (['YEAR'] as const) : [])];
  const name = (p: Pick<ExportParams, 'what' | 'from' | 'to' | 'unmask'>) =>
    [p.what ?? title, p.from, p.to, !p.unmask && t('dacc.exp.maskedFile')]
      .filter(Boolean)
      .join('_');
  const opt = { unmask, address: !unmask && address };
  const range = info.from
    ? info.from === info.to
      ? info.from
      : `${info.from} ~ ${info.to}`.replace(/-/g, '.')
    : null;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('dacc.exp.tableTitle', { v0: title })}
      size="md"
    >
      <div className={styles.form}>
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
          <p className={styles.hint}>
            {t(unmask ? 'dacc.exp.openHint' : 'dacc.exp.tableMaskHint')}
          </p>
          {!unmask && (
            <div className={styles.checks}>
              {hasAddress && (
                <Checkbox
                  label={t('dacc.exp.maskAddr')}
                  checked={address}
                  onCheckedChange={(v) => {
                    setAddress(v === true);
                    if (screen) onScreenMask(true, v === true);
                  }}
                />
              )}
              <Checkbox
                label={t('dacc.exp.maskScreen')}
                checked={screen}
                onCheckedChange={(v) => {
                  setScreen(v === true);
                  onScreenMask(v === true, address);
                }}
              />
            </div>
          )}
        </div>
        <dl className={styles.sum}>
          {range && (
            <div>
              <dt>{t('dacc.exp.period')}</dt>
              <dd>{range}</dd>
            </div>
          )}
          <div>
            <dt>{t('dacc.exp.count')}</dt>
            <dd>{t('dacc.exp.rows', { v0: count.toLocaleString() })}</dd>
          </div>
        </dl>
        <p className={styles.hint}>{t('dacc.exp.tableHint')}</p>

        {needs.length > 0 ? (
          <AskApproval
            needs={needs}
            disabled={!count}
            onAsk={async (reason) => {
              await api('/data-access/exports', {
                method: 'POST',
                body: JSON.stringify({ menu, what: title, reason, unmask, ...read(opt) }),
              });
              await reload();
            }}
          />
        ) : (
          <FileButtons
            count={count}
            onGet={(f) => save(opt, f, name({ what: title, ...info, unmask }), count)}
          />
        )}
        <MyExports
          mine={mine}
          reload={reload}
          filePath={(id) => `/data-access/exports/${id}/file`}
          fileName={name}
        />
      </div>
    </Modal>
  );
}
