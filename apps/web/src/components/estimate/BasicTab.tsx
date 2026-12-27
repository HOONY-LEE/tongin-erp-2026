import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../../lib/api';
import { formatPhone } from '../../lib/phone';
import { useAuth } from '../../auth/AuthContext';
import { Input, PhoneInput, Select, useToast } from '../ui';
import { AddressField } from '../ui/AddressField';
import { ADDRESS_PARTS, addrKey } from '../ui/address';
import { SaveBar } from './parts';
import { DistanceCard } from './DistanceCard';
import { useTabForm } from './useTabForm';
import type { EstimateDetailData, TabProps } from './types';
import styles from './estimate.module.css';
import { LEAD_STATUS_LABEL } from '../../i18n/codes';
import { DatePicker, Textarea } from '../ui';

interface ProductRow {
  id: string;
  name: string;
  serviceLine: string;
  isActive?: boolean;
}

interface BasicForm {
  customerName: string;
  customerPhone: string;
  productId: string;
  visitDate: string;
  moveDate: string;
  workInstructions: string;
  /** 주소 — AddressField 키(fromZipcode, toAddr …) 그대로 */
  addr: Record<string, string>;
}

const derive = (d: EstimateDetailData): BasicForm => {
  const addr: Record<string, string> = {};
  for (const prefix of ['from', 'to'] as const) {
    for (const part of ADDRESS_PARTS) {
      const k = addrKey(prefix, part);
      const v = d[k as keyof EstimateDetailData];
      addr[k] = v == null ? '' : String(v);
    }
  }
  return {
    customerName: d.meta.customerName ?? '',
    customerPhone: d.meta.customerPhone ?? '',
    productId: d.productId,
    visitDate: d.lead?.visitDate ?? '',
    moveDate: d.lead?.moveDate ?? '',
    workInstructions: d.workInstructions ?? '',
    addr,
  };
};

function Info({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div>
      <div className={styles.infoLabel}>{label}</div>
      <div className={styles.infoValue}>{value || '-'}</div>
    </div>
  );
}

/** 1. 기본정보 — 견적서 머리 정보. 회색 칸은 다른 단계에서 정해지는 값이라 읽기만 한다. */
export function BasicTab({
  data,
  canEdit,
  onSaved,
  onDirtyChange,
  visit,
}: TabProps & {
  /** 현장 앱(폰) — 계약담당자 옆 '방문 예약' 칸 */
  visit?: ReactNode;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const { form, setForm, dirty, reset, accept } = useTabForm(data, derive, onDirtyChange);
  // 방문 예약(현장 앱 예약 창 등)으로 상담일이 바뀌면 다른 칸을 고치던 중이어도 상담일만은 새 값으로
  const savedVisit = data.lead?.visitDate ?? '';
  useEffect(() => {
    setForm((f) => (f.visitDate === savedVisit ? f : { ...f, visitDate: savedVisit }));
  }, [savedVisit, setForm]);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<ProductRow[]>([]);

  // 고객 이름·연락처는 고객 원장이라 고객 수정 권한이 있어야 고칠 수 있다
  const canEditCustomer = canEdit && can('CUSTOMER.UPDATE');

  useEffect(() => {
    api<ProductRow[]>('/products')
      .then(setProducts)
      .catch(() => setProducts([]));
  }, []);
  // 이사종류는 같은 서비스라인(이사/리빙/케어…) 안에서만 바꾼다
  const productOptions = useMemo(
    () =>
      products
        .filter((p) => !data.serviceLine || p.serviceLine === data.serviceLine)
        // '사용 안 함' 상품은 고를 수 없게 — 이미 이 견적에 걸린 상품은 그대로 보인다
        .filter((p) => p.isActive !== false || p.id === data.productId)
        .map((p) => ({ value: p.id, label: p.name })),
    [products, data.serviceLine, data.productId],
  );

  const set = <K extends keyof BasicForm>(k: K, v: BasicForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const setAddr = (k: string, v: string) => setForm((f) => ({ ...f, addr: { ...f.addr, [k]: v } }));

  // 고객명을 고칠 수 있으면 비워 둔 채 저장할 수 없다
  const canSave = !canEditCustomer || !!form.customerName.trim();

  const save = async (quiet = false): Promise<boolean> => {
    setSaving(true);
    try {
      const base = derive(data);
      if (
        canEditCustomer &&
        (form.customerName !== base.customerName || form.customerPhone !== base.customerPhone)
      ) {
        if (!form.customerName.trim()) throw new Error(t('est.nameReq'));
        // 전화번호는 고객 원장에, 이름은 아래에서 이 건에만 저장한다
        if (form.customerPhone && form.customerPhone !== base.customerPhone)
          await api(`/customers/${data.customerId}`, {
            method: 'PATCH',
            body: JSON.stringify({ phonePrimary: form.customerPhone }),
          });
      }
      const address: Record<string, string | number | undefined> = {};
      for (const [k, v] of Object.entries(form.addr)) {
        if (v === '') continue;
        address[k] = k.endsWith('Lat') || k.endsWith('Lng') ? Number(v) : v;
      }
      const next = await api<EstimateDetailData>(`/estimates/${data.id}/basic`, {
        method: 'PUT',
        body: JSON.stringify({
          productId: form.productId,
          customerName:
            canEditCustomer && form.customerName !== base.customerName
              ? form.customerName.trim()
              : undefined,
          ...address,
          // 비우면 날짜를 지운다('' → 서버에서 null)
          visitDate: form.visitDate,
          moveDate: form.moveDate,
          workInstructions: form.workInstructions,
        }),
      });
      accept(next);
      onSaved(next);
      if (!quiet) toast({ type: 'success', title: t('est.basicSaved') });
      return true;
    } catch (e) {
      toast({
        type: 'error',
        title: e instanceof ApiError || e instanceof Error ? e.message : t('est.saveFailed'),
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const m = data.meta;
  return (
    <div className={styles.panel} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className={styles.infoBox}>
        <Info label={t('est.estimator')} value={m.estimatorName} />
        {visit}
        {visit && <Info label={t('est.branchName')} value={m.orgUnitName} />}
        <Info
          label={t('est.estimatorPhone')}
          value={m.estimatorPhone ? formatPhone(m.estimatorPhone) : m.estimatorPhone}
        />
        {!visit && <Info label={t('est.branchName')} value={m.orgUnitName} />}
      </div>

      <div className={styles.row2}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {t('est.customerName')}
            {canEditCustomer && <span style={{ color: 'var(--ark-color-error-500)' }}> *</span>}
          </span>
          <Input
            value={form.customerName}
            onChange={(e) => set('customerName', e.target.value)}
            disabled={!canEditCustomer}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.phone')}</span>
          <PhoneInput
            value={form.customerPhone}
            onChange={(v) => set('customerPhone', v)}
            disabled={!canEditCustomer}
          />
        </label>
      </div>
      {canEdit && !canEditCustomer && (
        <div className={styles.sub} style={{ marginTop: -8 }}>
          {t('est.customerPermHint')}
        </div>
      )}

      <div className={styles.row2}>
        <div className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.moveKind')}</span>
          <Select
            value={form.productId}
            onValueChange={(v) => set('productId', v)}
            options={productOptions}
            disabled={!canEdit}
          />
        </div>
        <div className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.status')}</span>
          {/* 진행상태는 견적 확정·계약 전환 같은 실제 처리로만 바뀐다(임의로 고르면 흐름이 꼬인다) */}
          <Input value={m.leadStatus ? LEAD_STATUS_LABEL[m.leadStatus] : '-'} disabled readOnly />
        </div>
      </div>

      <div className={styles.divider} />

      <AddressField
        addrPrefix="from"
        label={t('est.fromAddr')}
        values={form.addr}
        setField={canEdit ? setAddr : () => undefined}
      />
      <AddressField
        addrPrefix="to"
        label={t('est.toAddr')}
        values={form.addr}
        setField={canEdit ? setAddr : () => undefined}
      />

      {/* 저장된 주소 기준 거리 — 주소를 바꾸면 저장할 때 다시 잰다 */}
      <DistanceCard
        data={data}
        onRuleSaved={() =>
          void api<EstimateDetailData>(`/estimates/${data.id}`)
            .then(onSaved)
            .catch(() => undefined)
        }
      />

      <div className={styles.divider} />

      <div className={styles.row2}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.receivedDate')}</span>
          <Input value={m.receivedDate ?? '-'} disabled readOnly />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.consultDate')}</span>
          <DatePicker
            value={form.visitDate}
            onChange={(v) => set('visitDate', v)}
            disabled={!canEdit}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.contractDate')}</span>
          <Input value={m.contractDate ?? t('est.beforeContract')} disabled readOnly />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('est.moveDate')}</span>
          <DatePicker
            value={form.moveDate}
            onChange={(v) => set('moveDate', v)}
            disabled={!canEdit}
          />
        </label>
      </div>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>{t('est.workNote')}</span>
        <Textarea
          rows={3}
          maxLength={2000}
          value={form.workInstructions}
          onChange={(e) => set('workInstructions', e.target.value)}
          placeholder={t('est.workNotePh')}
          disabled={!canEdit}
        />
      </label>

      <SaveBar
        step="basic"
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        canSave={canSave}
        onSave={save}
        onReset={reset}
      />
    </div>
  );
}
