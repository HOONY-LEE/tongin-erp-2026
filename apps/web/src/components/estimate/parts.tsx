import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Minus } from 'lucide-react';
import { Button, NumberPad, usesNumberPad, type NumberPadKind } from '../ui';
import { PHONE_Q, useMediaQuery } from '../../lib/useMediaQuery';
import { useAutoSaveStep, type SaveFn } from './autoSave';
import styles from './estimate.module.css';

export interface StepDef {
  key: string;
  label: string;
  /** 폰에서 한 줄에 다 들어가게 줄인 이름 */
  short?: string;
}

/**
 * 견적 4단계 탭. 단계 이동은 탭(tablist)의 의미라 Button 묶음이 아니라 탭 역할로 만든다 —
 * 좌우 화살표로 옮겨 다니고, 저장 안 한 변경이 있는 탭엔 점을 찍는다.
 */
export function StepTabs({
  steps,
  value,
  onChange,
  dirty,
}: {
  steps: StepDef[];
  value: string;
  onChange: (key: string) => void;
  dirty: Record<string, boolean>;
}) {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE_Q);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = steps[(i + (e.key === 'ArrowRight' ? 1 : steps.length - 1)) % steps.length];
    onChange(next.key);
    (
      e.currentTarget.parentElement?.children[steps.indexOf(next)] as HTMLElement | undefined
    )?.focus();
  };
  return (
    <div className={styles.steps} role="tablist" aria-label={t('est.steps')}>
      {steps.map((s, i) => {
        const active = s.key === value;
        return (
          <button
            key={s.key}
            type="button"
            role="tab"
            id={`est-tab-${s.key}`}
            aria-selected={active}
            aria-label={`${i + 1}. ${s.label}${dirty[s.key] ? ` · ${t('est.unsaved')}` : ''}`}
            aria-controls={`est-panel-${s.key}`}
            tabIndex={active ? 0 : -1}
            className={[styles.step, active ? styles.stepActive : ''].filter(Boolean).join(' ')}
            onClick={() => onChange(s.key)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className={styles.stepNo}>{i + 1}.</span>
            {(phone && s.short) || s.label}
            {dirty[s.key] && <span className={styles.dirtyDot} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** 단위가 안쪽에 붙은 숫자 입력 — "0 CBM", "90,000 원" */
/** 계산기 창 설정 — kind를 안 주면 단위가 '원'이면 금액, 아니면 소수 */
export interface PadOptions {
  kind?: NumberPadKind;
  presets?: number[];
  steps?: number[];
  /** 창 제목(안 주면 ariaLabel) */
  title?: string;
}

/** 빨간 동그라미 안 빼기(−) 단추 — 방·물품 빼기 */
export function MinusButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.minusBtn}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <span>
        <Minus size={14} strokeWidth={3.2} aria-hidden />
      </span>
    </button>
  );
}

export function UnitField({
  value,
  onChange,
  unit,
  disabled,
  ariaLabel,
  placeholder = '0',
  pad,
}: {
  value: string;
  onChange: (v: string) => void;
  unit: string;
  disabled?: boolean;
  ariaLabel: string;
  placeholder?: string;
  pad?: PadOptions;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const money = unit === '원' || pad?.kind === 'money';
  // 금액은 천 단위 콤마로 보여준다. 값 자체는 숫자만 들고 있고(아래 onChange에서 콤마를 뺀다),
  // 보기만 바꾸는 것이라 저장·계산에는 영향이 없다.
  const shown =
    money && value ? value.replace(/^(\d+)/, (int) => Number(int).toLocaleString('ko-KR')) : value;
  const shownPlaceholder =
    money && /^\d+$/.test(placeholder) ? Number(placeholder).toLocaleString('ko-KR') : placeholder;

  // 통인 FIELD(손가락 입력)는 칸을 누르면 숫자 계산기 창이 뜬다 — 옛 전자계약 앱과 같은 방식
  if (usesNumberPad()) {
    return (
      <>
        <button
          type="button"
          className={`${styles.unitField} ${styles.unitFieldBtn}`}
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={() => setOpen(true)}
        >
          <span className={value ? styles.unitValue : styles.unitPlaceholder}>
            {value ? shown : shownPlaceholder}
          </span>
          <span className={styles.unit}>{unit}</span>
        </button>
        <NumberPad
          open={open}
          title={pad?.title ?? t('numpad.input', { v0: ariaLabel })}
          value={value}
          unit={unit}
          kind={pad?.kind ?? (money ? 'money' : 'decimal')}
          presets={pad?.presets}
          steps={pad?.steps}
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
    <div className={styles.unitField}>
      <input
        inputMode="decimal"
        value={shown}
        placeholder={shownPlaceholder}
        disabled={disabled}
        aria-label={ariaLabel}
        // 숫자·소수점만 받는다(콤마는 보기용이라 입력값에서 뺀다)
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        onFocus={(e) => e.target.select()}
      />
      <span className={styles.unit}>{unit}</span>
    </div>
  );
}

/** 탭 맨 아래에 붙어 따라오는 저장 바 */
export function SaveBar({
  step,
  soft = false,
  dirty,
  saving,
  canEdit,
  onSave,
  onReset,
  hint,
  lockedReason,
  canSave = true,
}: {
  /** 단계 이름 — 자동 저장이 저장 못 한 단계로 되돌릴 때 쓴다 */
  step: string;
  /** 필수 칸이 비었어도 다른 단계로 옮길 수 있다(저장은 채운 뒤에) */
  soft?: boolean;
  dirty: boolean;
  saving: boolean;
  canEdit: boolean;
  onSave: SaveFn;
  onReset: () => void;
  hint?: ReactNode;
  /** 권한은 있지만 지금은 고칠 수 없는 이유(예: 고객 서명 완료) */
  lockedReason?: string;
  /** 필수 항목이 다 채워졌는지 — false면 저장 버튼을 막는다 */
  canSave?: boolean;
}) {
  const { t } = useTranslation();
  const auto = useAutoSaveStep(
    step,
    { dirty, canSave, soft, save: onSave },
    saving,
    canEdit && !lockedReason,
  );
  if (!canEdit || lockedReason) {
    return (
      <div className={styles.saveBar}>
        <span className={styles.saveHint}>{lockedReason ?? t('est.readonly')}</span>
      </div>
    );
  }
  if (auto.enabled) {
    return (
      <div className={styles.saveBar}>
        <span className={styles.saveHint}>
          {saving
            ? t('est.saving')
            : dirty
              ? t(canSave ? 'est.autoPending' : 'est.autoNeed')
              : hint}
        </span>
        {auto.saved && !saving && (
          <span className={styles.autoSaved} role="status">
            <Check size={15} aria-hidden /> {t('est.autoSaved')}
          </span>
        )}
        {dirty && (
          <Button variant="ghost" onClick={onReset} disabled={saving}>
            {t('est.revert')}
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className={styles.saveBar}>
      <span className={styles.saveHint}>{dirty ? t('est.unsavedChanges') : hint}</span>
      {dirty && (
        <Button variant="ghost" onClick={onReset} disabled={saving}>
          {t('est.revert')}
        </Button>
      )}
      <Button
        variant="primary"
        onClick={() => void onSave()}
        disabled={!dirty || !canSave || saving}
      >
        {saving ? t('est.saving') : t('est.save')}
      </Button>
    </div>
  );
}
