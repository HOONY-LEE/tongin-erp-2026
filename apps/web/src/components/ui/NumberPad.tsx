import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Delete, X } from 'lucide-react';
import styles from './NumberPad.module.css';

/**
 * 숫자 계산기(키패드) 창 — 옛 통인 전자계약(homenmove) 앱과 같은 모양·동작.
 * 폰은 아래에서 올라오는 시트, 태블릿·PC는 가운데 창.
 *
 * 종류(kind)마다 키패드가 다르다.
 *  - money  : 7 8 9 / 4 5 6 / 1 2 3 / ⌫ 0 000 · 아래 [초기화][확인] · 한글 금액 읽기(일백오십만 원)
 *  - decimal: 7 8 9 / 4 5 6 / 1 2 3 / . 0 .5  · 아래 [⌫][확인] (부피·평·톤처럼 소수 있는 값)
 *  - int    : 7 8 9 / 4 5 6 / 1 2 3 / 지움 0 ⌫ · 아래 [초기화][확인] (수량·인원 등)
 * presets(바로 고르기 칩)·steps(+더하기 칩)는 값 종류마다 넘긴다.
 * 처음 누른 숫자는 기존 값을 덮어쓴다(다시 쓰기), 그다음부터 이어 쓴다. 키보드(숫자·Backspace·Enter·Esc)도 된다.
 */
export type NumberPadKind = 'money' | 'decimal' | 'int';

export interface NumberPadProps {
  open: boolean;
  title: string;
  /** 지금 값(빈 값이면 '') */
  value: string;
  unit?: string;
  kind: NumberPadKind;
  presets?: number[];
  steps?: number[];
  /** 확인 — 입력한 값(아무것도 없으면 '') */
  onConfirm: (value: string) => void;
  onClose: () => void;
}

const MAX_MONEY_DIGITS = 12;
const toNum = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL = ['천', '백', '십', ''];
const BIG = ['', '만', '억', '조'];
/** 1500000 → '백오십만' (옛 앱과 같은 읽기: 일천→천, 일만→만) */
export function koreanAmount(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (!n) return '';
  const parts: string[] = [];
  for (let b = 0; n > 0 && b < BIG.length; b++) {
    const group = n % 10000;
    n = Math.floor(n / 10000);
    if (!group) continue;
    let word = '';
    String(group)
      .padStart(4, '0')
      .split('')
      .map(Number)
      .forEach((d, i) => {
        if (!d) return;
        const small = SMALL[i];
        word += (d === 1 && small ? '' : DIGIT[d]) + small;
      });
    if (group === 1 && BIG[b] === '만') word = '';
    parts.unshift(word + BIG[b]);
  }
  return parts.join(' ');
}

/** 칩 글자 — 10000 → '1만', 5000 → '5천' */
const chipMoney = (v: number) =>
  v >= 10000 && v % 10000 === 0
    ? `${v / 10000}만`
    : v >= 1000 && v % 1000 === 0
      ? `${v / 1000}천`
      : v.toLocaleString();

const KEYS: Record<NumberPadKind, string[]> = {
  decimal: ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '.5'],
  money: ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'back', '0', '000'],
  int: ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'C', '0', 'back'],
};

/** 지금 값에 누른 키를 이어 붙인다 */
function appendKey(cur: string, key: string, money: boolean): string {
  if (key === '.') return cur.includes('.') ? cur : cur === '' ? '0.' : `${cur}.`;
  if (key === '.5') return cur.includes('.') ? cur : cur === '' ? '0.5' : `${cur}.5`;
  if (key === '000' && (cur === '' || cur === '0')) return cur;
  const next = cur === '0' ? key : cur + key;
  return money && next.replace(/\D/g, '').length > MAX_MONEY_DIGITS ? cur : next;
}

/**
 * 창 없이 화면 안에 바로 놓는 숫자판 — 물품 추가 창처럼 다른 칸과 함께 쓸 때.
 * 누를 때마다 바로 값이 바뀐다(확인 없음). 처음 누른 숫자는 있던 값을 덮어쓴다.
 * 소수(decimal)는 지우기 키가 자리에 없어 창 아래 단추줄에 EraseButton을 함께 놓는다.
 */
export function InlineNumberPad({
  value,
  onChange,
  kind,
  unit,
  presets,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  kind: 'decimal' | 'int';
  unit: string;
  presets?: number[];
  label: string;
}) {
  const { t } = useTranslation();
  const touched = useRef(false);
  // 화면이 다시 그려지기 전에 연달아 눌러도 빠지지 않게 방금 값을 들고 있는다
  const now = useRef(value);
  now.current = value;
  // 밖(창 아래 지우기 단추)에서 바뀐 값은 이어 쓴다
  const mine = useRef(value);
  useEffect(() => {
    if (value !== mine.current) {
      mine.current = value;
      touched.current = true;
    }
  }, [value]);
  const put = (v: string) => {
    touched.current = true;
    mine.current = v;
    now.current = v;
    onChange(v);
  };
  const press = (key: string) => {
    if (key === 'back') put(now.current.slice(0, -1));
    else if (key === 'C') put('');
    else put(appendKey(touched.current ? now.current : '', key, false));
  };
  // 키보드가 있는 태블릿 — 글자 칸에 적는 중이 아니면 숫자 키를 받는다
  const live = useRef(press);
  useEffect(() => {
    live.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Backspace') live.current('back');
      else if (/^[0-9]$/.test(e.key) || (e.key === '.' && kind === 'decimal')) live.current(e.key);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [kind]);

  return (
    <div className={styles.inline} role="group" aria-label={label}>
      <div className={styles.display}>
        <span className={styles.inlineLabel}>{label}</span>
        <output className={styles.value}>{value || '0'}</output>
        <span className={styles.unit}>{unit}</span>
      </div>
      {!!presets?.length && (
        <div className={styles.chips}>
          {presets.map((v) => (
            <button
              key={v}
              type="button"
              className={styles.chip}
              onClick={() => {
                mine.current = String(v);
                onChange(String(v));
                // 고른 뒤 숫자를 누르면 이어 쓰지 않고 새로 쓴다
                touched.current = false;
              }}
            >
              {v}
              {unit}
            </button>
          ))}
        </div>
      )}
      <div className={styles.keys}>
        {KEYS[kind].map((k) => (
          <button
            key={k}
            type="button"
            className={styles.key}
            onClick={() => press(k)}
            aria-label={k === 'back' ? t('numpad.back') : k === 'C' ? t('numpad.clear') : undefined}
          >
            {k === 'back' ? (
              <Delete size={22} />
            ) : k === 'C' ? (
              <span className={styles.keyText}>{t('numpad.clearShort')}</span>
            ) : (
              k
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 숫자 한 자리 지우기 — 숫자판이 있는 창의 아래 단추줄 왼쪽 */
export function EraseButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={`${styles.backBtn} ${styles.erase}`}
      onClick={onClick}
      aria-label={t('numpad.back')}
    >
      <Delete size={26} />
    </button>
  );
}

export function NumberPad({
  open,
  title,
  value,
  unit,
  kind,
  presets,
  steps,
  onConfirm,
  onClose,
}: NumberPadProps) {
  const { t, i18n } = useTranslation();
  const [st, setSt] = useState({ draft: '', touched: false });
  const draft = st.draft;
  const money = kind === 'money';
  const decimal = kind === 'decimal';

  // 열 때마다 지금 값으로 시작(처음 누르는 숫자는 덮어쓴다)
  useEffect(() => {
    if (open) setSt({ draft: value && toNum(value) ? String(toNum(value)) : '', touched: false });
  }, [open, value]);

  // 열려 있는 동안 뒤 화면이 스크롤되지 않게
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const append = (cur: string, key: string) => appendKey(cur, key, money);
  const type = (key: string) =>
    setSt((s) => ({ draft: append(s.touched ? s.draft : '', key), touched: true }));
  const back = () => setSt((s) => ({ draft: s.draft.slice(0, -1), touched: true }));
  const set = (v: string) => setSt({ draft: v, touched: true });
  const confirm = () => onConfirm(draft === '' ? '' : String(toNum(draft)));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Enter') {
        e.preventDefault();
        confirm();
      } else if (e.key === 'Backspace') back();
      else if (/^[0-9]$/.test(e.key)) type(e.key);
      else if (e.key === '.' && decimal) type('.');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // confirm·type은 draft를 따라 새로 만들어진다(draft가 바뀌면 다시 붙인다)
  }, [open, draft, decimal]);

  if (!open) return null;

  const shown = draft === '' ? '0' : money ? toNum(draft).toLocaleString() : draft;
  const ko = i18n.language?.startsWith('ko');
  const reading = toNum(draft)
    ? ko
      ? `${koreanAmount(toNum(draft))} ${unit ?? t('numpad.won')}`
      : `${toNum(draft).toLocaleString()} ${unit ?? t('numpad.won')}`
    : t('numpad.moneyPh');

  const press = (key: string) => {
    if (key === 'back') back();
    else if (key === 'C') set('');
    else type(key);
  };

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.head}>
          <span className={styles.title}>{title}</span>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t('numpad.close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className={styles.display}>
          <span className={styles.value}>{shown}</span>
          {unit && <span className={styles.unit}>{unit}</span>}
        </div>

        {money && (
          <div className={styles.reading}>
            <span className={styles.readingLabel}>{t('numpad.hangul')}</span>
            <span>{reading}</span>
          </div>
        )}

        {!!presets?.length && (
          <div className={styles.chips}>
            {presets.map((p) => (
              <button key={p} type="button" className={styles.chip} onClick={() => set(String(p))}>
                {money ? chipMoney(p) : p}
                {unit}
              </button>
            ))}
          </div>
        )}
        {!!steps?.length && (
          <div className={styles.chips}>
            {steps.map((p) => (
              <button
                key={p}
                type="button"
                className={styles.chip}
                onClick={() => setSt((s) => ({ draft: String(toNum(s.draft) + p), touched: true }))}
              >
                +{chipMoney(p)}
              </button>
            ))}
          </div>
        )}

        <div className={styles.keys}>
          {KEYS[kind].map((k) => (
            <button
              key={k}
              type="button"
              className={styles.key}
              onClick={() => press(k)}
              aria-label={
                k === 'back' ? t('numpad.back') : k === 'C' ? t('numpad.clear') : undefined
              }
            >
              {k === 'back' ? (
                <Delete size={26} />
              ) : k === 'C' ? (
                <span className={styles.keyText}>{t('numpad.clearShort')}</span>
              ) : (
                k
              )}
            </button>
          ))}
        </div>

        <div className={styles.foot}>
          {decimal ? (
            <button
              type="button"
              className={styles.backBtn}
              onClick={back}
              aria-label={t('numpad.back')}
            >
              <Delete size={28} />
            </button>
          ) : (
            <button type="button" className={styles.resetBtn} onClick={() => set('')}>
              {t('numpad.reset')}
            </button>
          )}
          <button type="button" className={styles.okBtn} onClick={confirm}>
            {t('numpad.ok')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 계산기 창을 쓰는 화면인지 — 통인 FIELD(현장 앱, 손가락 입력)에서만. works(PC)는 바로 타이핑 */
export const usesNumberPad = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.app === 'planner';
