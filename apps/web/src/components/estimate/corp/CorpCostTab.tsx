import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { B2B_COST_SECTIONS, b2bSheetTotals, type B2bCostSection } from '@tongin/shared';
import { api, ApiError } from '../../../lib/api';
import { Input, NumberPad, usesNumberPad, useToast, type NumberPadKind } from '../../ui';
import { SaveBar } from '../parts';
import styles from '../estimate.module.css';
import c from './corp.module.css';
import { SheetPager } from './SheetPager';
import { useCorpForm } from './useCorpForm';
import { num, uid, won, type CorpCatalog, type CorpData, type CorpTabProps } from './types';

interface RowF {
  uid: string;
  section: B2bCostSection;
  name: string;
  spec: string;
  qty: string;
  unit: string;
  unitPrice: string;
  note: string;
}
interface SheetF {
  uid: string;
  itemName: string;
  workType: string;
  workContent: string;
  note: string;
  /** 비율은 화면에서 % 숫자로(5 = 5%) */
  overhead: string;
  admin: string;
  profit: string;
  quotedOverride: string;
  rows: RowF[];
}

const pct = (r: number) => String(Math.round(r * 10000) / 100);
const emptyRow = (section: B2bCostSection): RowF => ({
  uid: uid(),
  section,
  name: '',
  spec: '',
  qty: '0',
  unit: '',
  unitPrice: '0',
  note: '',
});

function blankSheet(catalog: CorpCatalog): SheetF {
  const rows = B2B_COST_SECTIONS.flatMap((sec) => {
    const pre = catalog.presets.filter((p) => p.section === sec);
    return Array.from({ length: Math.max(catalog.sectionRows[sec] ?? 0, pre.length) }, (_, i) => ({
      ...emptyRow(sec),
      name: pre[i]?.name ?? '',
      spec: pre[i]?.spec ?? '',
      unit: pre[i]?.unit ?? '',
    }));
  });
  return {
    uid: uid(),
    itemName: '',
    workType: '',
    workContent: '',
    note: '',
    overhead: '5',
    admin: '10',
    profit: '10',
    quotedOverride: '',
    rows,
  };
}

const derive = (d: CorpData): { sheets: SheetF[] } => ({
  sheets: d.sheets.map((s) => ({
    uid: uid(),
    itemName: s.itemName ?? '',
    workType: s.workType ?? '',
    workContent: s.workContent ?? '',
    note: s.note ?? '',
    overhead: pct(s.overheadRate),
    admin: pct(s.adminRate),
    profit: pct(s.profitRate),
    quotedOverride: s.quotedOverride === null ? '' : String(s.quotedOverride),
    rows: s.rows.map((r) => ({
      uid: uid(),
      section: r.section,
      name: r.name ?? '',
      spec: r.spec ?? '',
      qty: String(r.qty),
      unit: r.unit ?? '',
      unitPrice: String(r.unitPrice),
      note: r.note ?? '',
    })),
  })),
});

const totalsOf = (s: SheetF) =>
  b2bSheetTotals({
    rows: s.rows,
    overheadRate: num(s.overhead) / 100,
    adminRate: num(s.admin) / 100,
    profitRate: num(s.profit) / 100,
    quotedOverride: s.quotedOverride === '' ? null : num(s.quotedOverride),
  });

/** 숫자 칸 — 보일 때만 천 단위 콤마. 통인 FIELD에서는 누르면 숫자 계산기 창이 뜬다 */
function NumCell({
  value,
  onChange,
  disabled,
  label,
  decimals,
  kind,
  unit,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  label: string;
  decimals?: boolean;
  /** 계산기 종류(안 주면 decimals면 소수, 아니면 금액) */
  kind?: NumberPadKind;
  unit?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const shown = value ? value.replace(/^(\d+)/, (n) => Number(n).toLocaleString('ko-KR')) : '';
  if (usesNumberPad()) {
    const padKind = kind ?? (decimals ? 'decimal' : 'money');
    return (
      <>
        <button
          type="button"
          className={`${c.cell} ${c.cellNum} ${c.cellBtn}`}
          aria-label={label}
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          {shown}
        </button>
        <NumberPad
          open={open}
          title={t('numpad.input', { v0: label })}
          value={value}
          unit={unit ?? (padKind === 'money' ? t('numpad.won') : undefined)}
          kind={padKind}
          onConfirm={(v) => {
            onChange(v);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      </>
    );
  }
  return (
    <input
      className={`${c.cell} ${c.cellNum}`}
      inputMode={decimals ? 'decimal' : 'numeric'}
      aria-label={label}
      value={shown}
      disabled={disabled}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(e.target.value.replace(decimals ? /[^\d.]/g : /\D/g, ''))}
    />
  );
}

export function CorpCostTab({
  estimateId,
  data,
  catalog,
  canEdit,
  priceLocked,
  onSaved,
  onDirtyChange,
}: CorpTabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useCorpForm(
    data,
    derive,
    onDirtyChange,
    'cost',
    !!priceLocked,
  );
  const [saving, setSaving] = useState(false);
  const [sheetNo, setSheetNo] = useState(1);
  const editable = canEdit;
  // 고객 서명 뒤 — 금액에 닿는 칸(수량·단가·비율·견적가, 줄·장 추가·삭제)만 잠근다
  const money = editable && !priceLocked;
  const idx = Math.min(sheetNo, form.sheets.length) - 1;
  const sheet = form.sheets[idx];
  const tot = totalsOf(sheet);
  const all = form.sheets.reduce((a, s) => a + totalsOf(s).quoted, 0);

  const patch = (fn: (s: SheetF) => SheetF) =>
    setForm((f) => ({ sheets: f.sheets.map((s, i) => (i === idx ? fn(s) : s)) }));
  const setField = (k: keyof Omit<SheetF, 'uid' | 'rows'>, v: string) =>
    patch((s) => ({ ...s, [k]: v }));
  const setRow = (u: string, k: keyof Omit<RowF, 'uid' | 'section'>, v: string) =>
    patch((s) => ({ ...s, rows: s.rows.map((r) => (r.uid === u ? { ...r, [k]: v } : r)) }));
  const addRow = (sec: B2bCostSection) =>
    patch((s) => {
      const last = s.rows.map((r) => r.section).lastIndexOf(sec);
      const rows = [...s.rows];
      rows.splice(last + 1, 0, emptyRow(sec));
      return { ...s, rows };
    });

  const save = async (quiet = false): Promise<boolean> => {
    setSaving(true);
    try {
      const next = await api<CorpData>(`/estimates/${estimateId}/corp/cost`, {
        method: 'PUT',
        body: JSON.stringify({
          sheets: form.sheets.map((s) => ({
            itemName: s.itemName,
            workType: s.workType,
            workContent: s.workContent,
            note: s.note,
            overheadRate: num(s.overhead) / 100,
            adminRate: num(s.admin) / 100,
            profitRate: num(s.profit) / 100,
            quotedOverride: s.quotedOverride === '' ? null : num(s.quotedOverride),
            rows: s.rows.map((r) => ({
              section: r.section,
              name: r.name,
              spec: r.spec,
              qty: num(r.qty),
              unit: r.unit,
              unitPrice: num(r.unitPrice),
              note: r.note,
            })),
          })),
        }),
      });
      accept(next);
      onSaved(next);
      if (!quiet) toast({ type: 'success', title: t('corp.saved') });
      return true;
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('corp.saveFailed') });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const rateLine = (k: 'overhead' | 'admin' | 'profit', label: string, amount: number) => (
    <div className={c.sumRow}>
      <span>{label}</span>
      <span className={c.rate}>
        <NumCell
          value={sheet[k]}
          onChange={(v) => setField(k, v)}
          disabled={!money}
          label={label}
          decimals
          unit="%"
        />
        %
      </span>
      <b>
        {won(amount)} {t('corp.won')}
      </b>
    </div>
  );

  return (
    <div className={styles.panel} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <SheetPager
        title={t('corp.sheetCost')}
        count={form.sheets.length}
        value={idx + 1}
        onChange={setSheetNo}
        onAdd={
          money
            ? () => {
                setForm((f) => ({ sheets: [...f.sheets, blankSheet(catalog)] }));
                setSheetNo(form.sheets.length + 1);
              }
            : undefined
        }
        onRemove={
          money && form.sheets.length > 1
            ? () => {
                setForm((f) => ({ sheets: f.sheets.filter((_, i) => i !== idx) }));
                setSheetNo(Math.max(1, idx));
              }
            : undefined
        }
      />

      <fieldset className={c.group} disabled={!editable}>
        <div className={styles.row2}>
          {(
            [
              ['itemName', 'corp.itemTitle'],
              ['workType', 'corp.workType'],
              ['workContent', 'corp.workContent'],
              ['note', 'corp.note'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className={styles.field}>
              <span className={styles.fieldLabel}>{t(label)}</span>
              <Input value={sheet[k]} onChange={(e) => setField(k, e.target.value)} />
            </label>
          ))}
        </div>
      </fieldset>

      <div className={c.netTitle}>{t('corp.netCost')}</div>
      {B2B_COST_SECTIONS.map((sec) => (
        <section key={sec} className={c.costSec}>
          <div className={c.costSecHead}>
            <b>{t(`corp.sec.${sec}`)}</b>
            <span>
              {won(tot.sections[sec])} {t('corp.won')}
            </span>
          </div>
          <div className={`${c.costGrid} ${c.costGridHead}`}>
            <span>{t('corp.col.name')}</span>
            <span>{t('corp.col.spec')}</span>
            <span>{t('corp.col.qty')}</span>
            <span>{t('corp.col.unit')}</span>
            <span>{t('corp.col.unitPrice')}</span>
            <span>{t('corp.col.amount')}</span>
            <span>{t('corp.col.note')}</span>
          </div>
          {sheet.rows
            .filter((r) => r.section === sec)
            .map((r) => (
              <div key={r.uid} className={c.costGrid}>
                <input
                  className={`${c.cell} ${c.cellName}`}
                  aria-label={t('corp.col.name')}
                  placeholder={t('corp.col.name')}
                  value={r.name}
                  disabled={!editable}
                  onChange={(e) => setRow(r.uid, 'name', e.target.value)}
                />
                <input
                  className={c.cell}
                  aria-label={t('corp.col.spec')}
                  placeholder={t('corp.col.spec')}
                  value={r.spec}
                  disabled={!editable}
                  onChange={(e) => setRow(r.uid, 'spec', e.target.value)}
                />
                <NumCell
                  value={r.qty}
                  label={t('corp.col.qty')}
                  disabled={!money}
                  decimals
                  onChange={(v) => setRow(r.uid, 'qty', v)}
                />
                <input
                  className={c.cell}
                  aria-label={t('corp.col.unit')}
                  placeholder={t('corp.col.unit')}
                  value={r.unit}
                  disabled={!editable}
                  onChange={(e) => setRow(r.uid, 'unit', e.target.value)}
                />
                <NumCell
                  value={r.unitPrice}
                  label={t('corp.col.unitPrice')}
                  disabled={!money}
                  onChange={(v) => setRow(r.uid, 'unitPrice', v)}
                />
                <span className={c.amount}>{won(num(r.qty) * num(r.unitPrice))}</span>
                <input
                  className={c.cell}
                  aria-label={t('corp.col.note')}
                  placeholder={t('corp.col.note')}
                  value={r.note}
                  disabled={!editable}
                  onChange={(e) => setRow(r.uid, 'note', e.target.value)}
                />
              </div>
            ))}
          {money && (
            <button type="button" className={c.addRow} onClick={() => addRow(sec)}>
              <Plus size={14} /> {t('corp.addRow')}
            </button>
          )}
        </section>
      ))}

      <div className={c.sums}>
        <div className={c.sumRow}>
          <span>{t('corp.subtotal')}</span>
          <span />
          <b>
            {won(tot.subtotal)} {t('corp.won')}
          </b>
        </div>
        {rateLine('overhead', t('corp.overhead'), tot.overhead)}
        {rateLine('admin', t('corp.admin'), tot.admin)}
        {rateLine('profit', t('corp.profit'), tot.profit)}
        <div className={c.sumRow}>
          <span>{t('corp.totalCost')}</span>
          <span />
          <b>
            {won(tot.totalServiceCost)} {t('corp.won')}
          </b>
        </div>
        <div className={`${c.sumRow} ${c.sumQuoted}`}>
          <span>{t('corp.quoted')}</span>
          <span className={`${c.rate} ${c.rateWide}`}>
            <NumCell
              value={sheet.quotedOverride}
              label={t('corp.quoted')}
              disabled={!money}
              onChange={(v) => setField('quotedOverride', v)}
            />
          </span>
          <b>
            {won(tot.quoted)} {t('corp.won')}
          </b>
        </div>
        <div className={styles.sub}>
          {t('corp.quotedHint', { v: won(Math.floor(tot.totalServiceCost / 10000) * 10000) })} ·{' '}
          {t('corp.costHint')}
        </div>
      </div>

      {form.sheets.length > 1 && (
        <div className={c.grand}>
          <span>{t('corp.allSheets')}</span>
          <b>
            {won(all)} {t('corp.won')}
          </b>
        </div>
      )}

      <SaveBar
        step="cost"
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        hint={priceLocked ? t('est.signedPriceHint') : undefined}
        onSave={save}
        onReset={reset}
      />
    </div>
  );
}
