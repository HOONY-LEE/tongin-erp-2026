import { forwardRef, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { Select as AkronSelect, type SelectOption, type SelectProps } from '@sunghoon_lee/akron-ui';
import { PHONE_Q, useMediaQuery } from '../../lib/useMediaQuery';
import styles from './Select.module.css';

type Props = SelectProps & { 'aria-label'?: string };

/**
 * 드롭다운(공통) — 화면 크기에 맞춰 목록을 다르게 연다.
 *  - 폰: 화면 아래에서 올라오는 창(큰 줄, 한 손으로 누르기 쉽게)
 *  - 태블릿: 칸 아래 펼침 목록 — 손가락용 큰 줄(base.css의 pointer: coarse)
 *  - PC: 칸 아래 펼침 목록
 * 칸 모양은 어디서나 같다. akron Select를 바로 쓰지 말고 이것을 쓴다.
 */
export const Select = forwardRef<HTMLButtonElement, Props>(function Select(props, ref) {
  const phone = useMediaQuery(PHONE_Q);
  return phone ? <SheetSelect {...props} ref={ref} /> : <AkronSelect {...props} ref={ref} />;
});

const SheetSelect = forwardRef<HTMLButtonElement, Props>(function SheetSelect(
  { value, defaultValue, onValueChange, open, defaultOpen, onOpenChange, ...rest },
  ref,
) {
  const { t } = useTranslation();
  const [innerOpen, setInnerOpen] = useState(!!defaultOpen);
  const [innerValue, setInnerValue] = useState(defaultValue ?? '');
  const isOpen = open ?? innerOpen;
  const current = value ?? innerValue;
  const setOpen = (v: boolean) => {
    setInnerOpen(v);
    onOpenChange?.(v);
  };
  const pick = (v: string) => {
    setInnerValue(v);
    if (v !== current) onValueChange?.(v);
    setOpen(false);
  };
  const btn = useRef<HTMLButtonElement | null>(null);
  const title =
    rest.label ??
    rest['aria-label'] ??
    (isOpen ? labelOf(btn.current) : undefined) ??
    rest.placeholder ??
    t('picker.pickOne');

  return (
    <>
      {/* 칸은 그대로 쓰고 펼침 목록만 막는다(open=false) */}
      <AkronSelect
        {...rest}
        ref={(el) => {
          btn.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        value={current}
        open={false}
        onOpenChange={(v) => v && setOpen(true)}
      />
      {isOpen && (
        <Sheet
          title={title}
          opener={btn}
          options={rest.options}
          value={current}
          onPick={pick}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
});

/** 칸 위에 따로 적은 이름표(label)를 찾아 목록 제목으로 쓴다 — '접수 유형 *' → '접수 유형' */
function labelOf(btn: HTMLElement | null): string | undefined {
  let el: HTMLElement | null = btn;
  for (let i = 0; el && i < 3; i++, el = el.parentElement) {
    const near = el.previousElementSibling;
    if (near?.matches('label, span, div') && !near.querySelector('input, button, textarea')) {
      const text = near.textContent?.replace(/\*/g, '').trim();
      if (text && text.length <= 24) return text;
    }
    if (el.tagName === 'LABEL') return undefined;
  }
  return undefined;
}

function Sheet({
  title,
  opener,
  options,
  value,
  onPick,
  onClose,
}: {
  title: string;
  /** 닫으면 포커스를 돌려줄 칸 */
  opener: RefObject<HTMLButtonElement | null>;
  options: SelectProps['options'];
  value: string;
  onPick: (v: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    // 입력칸에서 올라와 있던 자판을 내리고, 지금 고른 줄이 보이게 한다
    const el =
      list.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      list.current?.querySelector<HTMLElement>('[role="option"]');
    // 창(Modal)은 포커스가 밖으로 나가면 도로 끌어온다 — 먼저 놓고, 여기로 온 포커스는 알리지 않는다
    const mine = (e: FocusEvent) => e.stopPropagation();
    const node = root.current;
    node?.addEventListener('focusin', mine);
    (document.activeElement as HTMLElement | null)?.blur();
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
    // 뒤 화면·창까지 닫히지 않게 Esc는 여기서 먼저 받는다
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
    };
    window.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      node?.removeEventListener('focusin', mine);
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
      opener.current?.focus({ preventScroll: true });
    };
    // opener는 ref라 바뀌지 않는다
  }, [opener]);

  const row = (o: SelectOption) => (
    <button
      key={o.value}
      type="button"
      role="option"
      aria-selected={o.value === value}
      disabled={o.disabled}
      className={styles.row}
      onClick={() => onPick(o.value)}
    >
      <span>{o.label}</span>
      {o.value === value && <Check size={20} aria-hidden />}
    </button>
  );

  return createPortal(
    <div
      ref={root}
      className={styles.backdrop}
      data-floating=""
      // 창(Modal) 안에서 열어도 창이 '바깥을 눌렀다'고 닫히지 않게
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.head}>
          <b id={titleId}>{title}</b>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t('picker.close')}
          >
            <X size={20} />
          </button>
        </div>
        <div ref={list} className={styles.list} role="listbox" aria-labelledby={titleId}>
          {options.map((o) =>
            'options' in o ? (
              <div key={o.label} role="group" aria-label={o.label}>
                <div className={styles.group}>{o.label}</div>
                {o.options.map(row)}
              </div>
            ) : (
              row(o)
            ),
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
