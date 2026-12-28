import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import { DatePicker, Input, PhoneInput, Textarea, usesNumberPad, useToast } from '../../ui';
import { AddressField } from '../../ui/AddressField';
import { SaveBar, UnitField } from '../parts';
import styles from '../estimate.module.css';
import c from './corp.module.css';
import { useCorpForm } from './useCorpForm';
import type { CorpAddr, CorpData, CorpTabProps } from './types';

type Addr = Record<'zipcode' | 'addr' | 'addrDetail', string>;
interface Form {
  clientCompany: string;
  clientContact: string;
  clientPhone: string;
  clientEmail: string;
  hqCompany: string;
  hqContact: string;
  hqPhone: string;
  hqEmail: string;
  title: string;
  employeeCount: string;
  workDate1: string;
  workDate2: string;
  quoteDate: string;
  conditions: string;
  addresses: { from: Addr; to: Addr }[];
  workDetail1: string;
  workDetail2: string;
}

const toAddr = (a?: CorpAddr | null): Addr => ({
  zipcode: a?.zipcode ?? '',
  addr: a?.addr ?? '',
  addrDetail: a?.addrDetail ?? '',
});

function derive(d: CorpData): Form {
  const b = d.basic;
  const addresses = (b.addresses.length ? b.addresses : [{ from: null, to: null }]).map((p) => ({
    from: toAddr(p.from),
    to: toAddr(p.to),
  }));
  return {
    clientCompany: b.clientCompany ?? '',
    clientContact: b.clientContact ?? '',
    clientPhone: b.clientPhone ?? '',
    clientEmail: b.clientEmail ?? '',
    hqCompany: b.hqCompany ?? '',
    hqContact: b.hqContact ?? '',
    hqPhone: b.hqPhone ?? '',
    hqEmail: b.hqEmail ?? '',
    title: b.title ?? '',
    employeeCount: b.employeeCount === null ? '' : String(b.employeeCount),
    workDate1: b.workDate1 ?? '',
    workDate2: b.workDate2 ?? '',
    quoteDate: b.quoteDate ?? '',
    conditions: b.conditions ?? '',
    addresses,
    workDetail1: b.workDetail1 ?? '',
    workDetail2: b.workDetail2 ?? '',
  };
}

const Req = () => <span style={{ color: 'var(--ark-color-error-500)' }}> *</span>;

export function CorpBasicTab({ estimateId, data, canEdit, onSaved, onDirtyChange }: CorpTabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useCorpForm(data, derive, onDirtyChange, 'basic');
  const [saving, setSaving] = useState(false);
  // 고객 서명 뒤에도 고칠 수 있다(금액이 아닌 값)
  const editable = canEdit;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setAddr = (i: number, side: 'from' | 'to', key: string, v: string) => {
    if (key !== 'zipcode' && key !== 'addr' && key !== 'addrDetail') return;
    setForm((f) => ({
      ...f,
      addresses: f.addresses.map((p, j) =>
        j === i ? { ...p, [side]: { ...p[side], [key]: v } } : p,
      ),
    }));
  };

  const ok =
    !!form.clientCompany.trim() &&
    !!form.clientContact.trim() &&
    !!form.clientPhone.trim() &&
    !!form.hqCompany.trim() &&
    !!form.hqContact.trim() &&
    !!form.hqPhone.trim() &&
    !!form.workDate1 &&
    !!form.quoteDate;

  const save = async (quiet = false): Promise<boolean> => {
    if (!ok) {
      toast({ type: 'warning', title: t('corp.needBasic') });
      return false;
    }
    setSaving(true);
    try {
      const next = await api<CorpData>(`/estimates/${estimateId}/corp/basic`, {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          employeeCount: form.employeeCount ? Number(form.employeeCount) : null,
          workDate1: form.workDate1 || null,
          workDate2: form.workDate2 || null,
          quoteDate: form.quoteDate || null,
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

  const party = (pre: 'client' | 'hq') => (
    <fieldset className={c.group} disabled={!editable}>
      <legend className={c.groupTitle}>{t(pre === 'client' ? 'corp.client' : 'corp.hq')}</legend>
      <div className={styles.row2}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {t('corp.company')}
            <Req />
          </span>
          <Input
            value={form[`${pre}Company`]}
            onChange={(e) => set(`${pre}Company`, e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {t('corp.contact')}
            <Req />
          </span>
          <Input
            value={form[`${pre}Contact`]}
            onChange={(e) => set(`${pre}Contact`, e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {t('corp.phone')}
            <Req />
          </span>
          <PhoneInput value={form[`${pre}Phone`]} onChange={(v) => set(`${pre}Phone`, v)} />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('corp.email')}</span>
          <Input
            type="email"
            value={form[`${pre}Email`]}
            onChange={(e) => set(`${pre}Email`, e.target.value)}
          />
        </label>
      </div>
    </fieldset>
  );

  return (
    <div className={styles.panel} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {party('client')}
      {party('hq')}

      <fieldset className={c.group} disabled={!editable}>
        <legend className={c.groupTitle}>{t('corp.detail')}</legend>
        <div className={styles.row2}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('corp.title')}</span>
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              {t('corp.employees')} ({t('corp.people')})
            </span>
            {/* 통인 FIELD는 숫자 계산기 창(정수), works는 그대로 타이핑 */}
            {usesNumberPad() ? (
              <UnitField
                value={form.employeeCount}
                onChange={(v) => set('employeeCount', v.replace(/\D/g, ''))}
                unit={t('corp.people')}
                ariaLabel={t('corp.employees')}
                pad={{ kind: 'int', steps: [10, 50, 100] }}
              />
            ) : (
              <Input
                inputMode="numeric"
                value={form.employeeCount}
                onChange={(e) => set('employeeCount', e.target.value.replace(/\D/g, ''))}
              />
            )}
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              {t('corp.workDate1')}
              <Req />
            </span>
            <DatePicker
              value={form.workDate1}
              onChange={(v) => set('workDate1', v)}
              disabled={!editable}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('corp.workDate2')}</span>
            <DatePicker
              value={form.workDate2}
              onChange={(v) => set('workDate2', v)}
              disabled={!editable}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              {t('corp.quoteDate')}
              <Req />
            </span>
            <DatePicker
              value={form.quoteDate}
              onChange={(v) => set('quoteDate', v)}
              disabled={!editable}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('corp.conditions')}</span>
            <Input value={form.conditions} onChange={(e) => set('conditions', e.target.value)} />
          </label>
        </div>
      </fieldset>

      <fieldset className={c.group} disabled={!editable}>
        <legend className={c.groupTitle}>{t('corp.address')}</legend>
        {form.addresses.map((p, i) => (
          <div key={i} className={c.addrPair}>
            {i > 0 && editable && (
              <button
                type="button"
                className={c.addrRemove}
                aria-label={t('corp.removeAddress', { n: i + 1 })}
                onClick={() =>
                  setForm((f) => ({ ...f, addresses: f.addresses.filter((_, j) => j !== i) }))
                }
              >
                <X size={16} />
              </button>
            )}
            <AddressField
              addrPrefix=""
              label={t('corp.from', { n: i + 1 })}
              values={p.from}
              setField={editable ? (k, v) => setAddr(i, 'from', k, v) : () => undefined}
            />
            <AddressField
              addrPrefix=""
              label={t('corp.to', { n: i + 1 })}
              values={p.to}
              setField={editable ? (k, v) => setAddr(i, 'to', k, v) : () => undefined}
            />
          </div>
        ))}
        {editable && form.addresses.length < 3 && (
          <button
            type="button"
            className={c.dashedBtn}
            onClick={() =>
              setForm((f) => ({
                ...f,
                addresses: [...f.addresses, { from: toAddr(), to: toAddr() }],
              }))
            }
          >
            <Plus size={16} /> {t('corp.addAddress')}
          </button>
        )}
      </fieldset>

      <fieldset className={c.group} disabled={!editable}>
        {(['workDetail1', 'workDetail2'] as const).map((k, i) => (
          <label key={k} className={styles.field}>
            <span className={styles.fieldLabel}>{t('corp.workDetail', { n: i + 1 })}</span>
            <Textarea rows={3} value={form[k]} onChange={(e) => set(k, e.target.value)} />
          </label>
        ))}
      </fieldset>

      <SaveBar
        step="basic"
        soft
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        onSave={save}
        onReset={reset}
        canSave={ok}
      />
    </div>
  );
}
