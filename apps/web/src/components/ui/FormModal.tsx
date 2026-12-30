import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button, Combobox, Input, Modal, Textarea, useToast } from '@sunghoon_lee/akron-ui';
import { Select } from './Select';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import type { FormField } from './types';
import { AddressField } from './AddressField';
import { PhoneInput } from './PhoneInput';
import { DatePicker } from './DatePicker';
import { ChoiceChips } from './ChoiceChips';
import { ADDRESS_PARTS, addrKey } from './address';
import { fs } from '../../lib/fontScale';
import { SegmentedControl } from './SegmentedControl';
import { renderNewOption } from './newOption';

/** akron Input/Select 기본 라벨 스타일과 맞춘 커스텀 라벨(필수 표시는 테마색 *). */
function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <span
      style={{
        fontSize: 'var(--ark-font-size-sm)',
        fontWeight: 'var(--ark-font-weight-medium, 500)',
        color: 'var(--ark-color-text)',
        lineHeight: 'var(--ark-line-height-normal, 1.4)',
      }}
    >
      {label}
      {required && <span style={{ color: 'var(--ark-color-primary-500)' }}> *</span>}
    </span>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  fields: FormField[];
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  size?: 'sm' | 'md' | 'lg';
  /** 열릴 때 채워둘 초기값(예: 리드에서 고객 prefill). */
  initialValues?: Record<string, string>;
}

/** 필드 정의로 입력 폼을 렌더하는 공통 모달 (값 관리·필수검증·저장 라이프사이클 내장). */
export function FormModal({
  open,
  onOpenChange,
  title,
  fields,
  onSubmit,
  size = 'sm',
  initialValues,
}: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  // initialValues는 초기값 prefill용 — 직렬화 키로 변화 추적
  const initKey = JSON.stringify(initialValues ?? {});
  useEffect(() => {
    if (open) {
      setValues(initKey === '{}' ? {} : (JSON.parse(initKey) as Record<string, string>));
      setShowOptional(false);
    }
  }, [open, initKey]);

  const setField = (n: string, v: string) => setValues((s) => ({ ...s, [n]: v }));
  // 다른 칸 값에 따라 숨는 칸(showWhen) — 숨으면 필수 확인·저장에서 빠진다
  const shown = (f: FormField) =>
    !f.showWhen || f.showWhen.in.includes(values[f.showWhen.field] ?? '');

  // 필수 항목이 비었는지 — 문자열은 공백만 있어도 빈 값, 주소는 우편번호·기본주소까지
  // (예/아니오 필드는 '사용/사용 안 함' 선택형이라 둘 중 하나를 고르면 채운 것으로 본다)
  const isMissing = (f: FormField) =>
    f.type === 'address'
      ? !values[addrKey(f.addrPrefix ?? '', 'zipcode')]?.trim() ||
        !values[addrKey(f.addrPrefix ?? '', 'addr')]?.trim()
      : !values[f.name]?.trim();
  // 필수 항목이 모두 채워져야 저장 버튼 활성
  const canSubmit = fields.every((f) => !shown(f) || !f.required || !isMissing(f));

  const submit = async () => {
    for (const f of fields) {
      if (shown(f) && f.required && isMissing(f)) {
        toast({ type: 'warning', title: `${f.label} — ${t('common.required')}` });
        return;
      }
    }
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.virtual || !shown(f)) continue;
      if (f.type === 'address') {
        for (const part of ADDRESS_PARTS) {
          const key = addrKey(f.addrPrefix ?? '', part);
          const v = values[key];
          if (v === undefined || v === '') continue;
          payload[key] = part === 'lat' || part === 'lng' ? Number(v) : v;
        }
        // 출발지 법정동(주소 검색이 채운다) — 접수·견적만 받는다
        if (f.addrPrefix === 'from' && values.fromDong) payload.fromDong = values.fromDong;
        continue;
      }
      const v = values[f.name];
      if (v === undefined || v === '') {
        // 수정 폼에서 원래 있던 값을 지운 경우 — 지웠다는 걸 서버에 알린다(null)
        if (!f.required && initialValues?.[f.name]) payload[f.name] = null;
        continue;
      }
      payload[f.name] = f.type === 'number' ? Number(v) : f.type === 'boolean' ? v === 'true' : v;
    }
    setSaving(true);
    try {
      await onSubmit(payload);
      onOpenChange(false);
    } catch {
      // 실패 시 모달 유지 (오류 토스트는 onSubmit 측에서 처리)
    } finally {
      setSaving(false);
    }
  };

  const visibleFields = fields.filter((f) => shown(f) && !f.hidden && (f.required || f.alwaysShow));
  const hiddenFields = fields.filter((f) => shown(f) && !f.hidden && !f.required && !f.alwaysShow);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      size={size}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={submit} disabled={!canSubmit || saving}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {renderRows(visibleFields, values, setField)}
        {hiddenFields.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                alignSelf: 'flex-start',
                border: 'none',
                background: 'transparent',
                color: 'var(--ark-color-text-secondary)',
                fontSize: fs(13),
                cursor: 'pointer',
                padding: '2px 0',
              }}
            >
              {showOptional ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {t('ui.optional')}{' '}
              {showOptional ? t('ui.collapse') : t('ui.more', { n: hiddenFields.length })}
            </button>
            {showOptional && renderRows(hiddenFields, values, setField)}
          </>
        )}
      </div>
    </Modal>
  );
}

/** pairWithNext가 있으면 바로 다음 필드와 한 줄에 절반씩 배치. */
function renderRows(
  list: FormField[],
  values: Record<string, string>,
  setField: (n: string, v: string) => void,
) {
  const rows: ReactNode[] = [];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    // 이 칸 + 다음 칸 입력을 한 줄로(라벨 하나) — 예: [일반|제휴|전속] [상품 ▾]
    if (f.joinNext && i + 1 < list.length) {
      const next = list[i + 1];
      rows.push(
        <div key={f.name} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <FieldLabel label={f.label} required={f.required || next.required} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ flex: 'none' }}>{renderControl(f, values, setField)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>{renderControl(next, values, setField)}</div>
          </div>
        </div>,
      );
      i++;
      continue;
    }
    if (f.pairWithNext && i + 1 < list.length) {
      const next = list[i + 1];
      rows.push(
        <div key={f.name} style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>{renderField(f, values, setField)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>{renderField(next, values, setField)}</div>
        </div>,
      );
      i++;
    } else {
      rows.push(renderField(f, values, setField));
    }
  }
  return rows;
}

function renderField(
  field: FormField,
  values: Record<string, string>,
  setField: (n: string, v: string) => void,
) {
  const f = field;
  if (f.type === 'address') {
    return (
      <AddressField
        key={f.name}
        addrPrefix={f.addrPrefix ?? ''}
        label={f.label}
        required={f.required}
        values={values}
        setField={setField}
      />
    );
  }
  return (
    <div key={f.name} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <FieldLabel label={f.label} required={f.required} />
      {renderControl(field, values, setField)}
    </div>
  );
}

/** 칸의 입력 부분(라벨 없이) */
function renderControl(
  field: FormField,
  values: Record<string, string>,
  setField: (n: string, v: string) => void,
) {
  // 다른 칸 값에 따라 선택지를 바꾸는 칸
  const f: FormField = field.optionsBy
    ? { ...field, options: field.optionsBy.map[values[field.optionsBy.field] ?? ''] ?? [] }
    : field;
  const change = (v: string) => {
    setField(f.name, v);
    for (const r of f.resets ?? []) setField(r, '');
  };
  return (
    <>
      {f.type === 'segment' ? (
        <SegmentedControl
          value={values[f.name] ?? ''}
          onChange={change}
          options={(f.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
        />
      ) : f.type === 'chips' ? (
        <ChoiceChips
          aria-label={f.label}
          value={values[f.name] ?? ''}
          onChange={(v) => setField(f.name, v)}
          disabled={f.disabled}
          options={(f.options ?? []).map((o) => ({
            value: o.value,
            label: o.label,
            disabled: o.disabled,
          }))}
        />
      ) : f.type === 'select' && f.searchable ? (
        <Combobox
          key={field.optionsBy ? (values[field.optionsBy.field] ?? '') : f.name}
          value={values[f.name] || null}
          onChange={(v) => setField(f.name, v ?? '')}
          options={
            f.optionGroups
              ? f.optionGroups.flatMap((g) => g.options.map((o) => ({ ...o, group: g.label })))
              : (f.options ?? [])
          }
          placeholder={f.placeholder ?? i18n.t('ui.findByName')}
          searchPlaceholder={i18n.t('ui.find')}
          emptyMessage={i18n.t('ui.noMatch')}
          renderOption={renderNewOption}
          clearable
          disabled={f.disabled}
        />
      ) : f.type === 'select' || f.type === 'boolean' ? (
        <Select
          value={values[f.name] ?? ''}
          onValueChange={(v) => setField(f.name, v)}
          options={
            f.optionGroups ??
            f.options ??
            (f.type === 'boolean'
              ? [
                  { value: 'true', label: i18n.t('ui.use') },
                  { value: 'false', label: i18n.t('ui.notUse') },
                ]
              : [])
          }
          placeholder={f.placeholder}
          disabled={f.disabled}
        />
      ) : f.type === 'textarea' ? (
        <Textarea
          value={values[f.name] ?? ''}
          placeholder={f.placeholder}
          rows={f.rows ?? 5}
          onChange={(e) => setField(f.name, e.target.value)}
          disabled={f.disabled}
        />
      ) : f.type === 'tel' ? (
        // 연락처 — 보일 때만 하이픈, 값은 숫자만
        <PhoneInput
          value={values[f.name] ?? ''}
          onChange={(v) => setField(f.name, v)}
          disabled={f.disabled}
        />
      ) : f.type === 'date' ? (
        <DatePicker
          value={values[f.name] ?? ''}
          placeholder={f.placeholder}
          onChange={(v) => setField(f.name, v)}
          disabled={f.disabled}
        />
      ) : (
        <Input
          type={f.type === 'number' ? 'number' : 'text'}
          value={values[f.name] ?? ''}
          placeholder={f.placeholder}
          onChange={(e) => setField(f.name, e.target.value)}
          disabled={f.disabled}
        />
      )}
    </>
  );
}
