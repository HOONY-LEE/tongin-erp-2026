import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { isSonEomneunNal } from '../../lib/sonEomneunNal';
import { PHONE_Q, TOUCH_PHONE_Q, useMediaQuery } from '../../lib/useMediaQuery';
import styles from './DatePicker.module.css';

/**
 * 날짜 고르기 — 브라우저 기본 달력 대신 앱 공통(애플 느낌) 달력.
 * 값은 브라우저 date 입력과 같은 글자: 'YYYY-MM-DD'(mode='month'면 'YYYY-MM'), 비우면 ''.
 * 입력칸 모양은 공통 Input과 같고, 누르면 아래(자리가 없으면 위)에 달력이 뜬다.
 * 머리의 연도·월을 누르면 연도·월을 바로 고른다.
 * WORKS를 폰에서 쓸 때는 기기(iOS·안드로이드)가 주는 날짜 선택 창을 연다 — 손 없는 날은 고른 뒤 칸 안에 알려 준다.
 * 통인현장앱은 늘 이 달력을 쓴다 — 폰은 화면 아래에서 올라오는 큰 달력, 태블릿은 칸 아래 큰 달력.
 */
export interface DatePickerProps {
  value: string | null | undefined;
  onChange: (value: string) => void;
  mode?: 'date' | 'month';
  placeholder?: string;
  disabled?: boolean;
  /** 고를 수 있는 처음·끝(같은 형식) */
  min?: string;
  max?: string;
  /** 달력 아래 '지우기' — 날짜는 기본 켬, 월은 기본 끔 */
  clearable?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  style?: CSSProperties;
  /** 위에 붙는 이름(공통 Input의 label과 같은 모양) */
  label?: ReactNode;
  id?: string;
  'aria-label'?: string;
  autoFocus?: boolean;
  /** 한 번에 보여 줄 달 수(날짜 모드) — 2 이상이면 오늘이 있는 달부터 나란히 */
  months?: number;
  /** 손 없는 날 표시(음력 끝자리 9·0) — 통인현장앱은 기본 켬 */
  sonEomneun?: boolean;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const ym = (y: number, m: number) => `${y}-${p2(m + 1)}`;
const parse = (v: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(v ?? '');
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: m[3] ? Number(m[3]) : 1 } : null;
};

/** 통인현장앱인지 */
const isFieldApp = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.app === 'planner';
/** 연도 고르기 한 쪽에 보이는 햇수 */
const YEARS = 12;

/** 폰 — 고른 날이 손 없는 날이면 날짜 옆에 */
function SonTag({ date, label }: { date: Date; label: string }) {
  return isSonEomneunNal(date) ? <span className={styles.sonTag}>{label}</span> : null;
}

export function DatePicker({
  value,
  onChange,
  mode = 'date',
  placeholder,
  disabled,
  min,
  max,
  clearable: clearableProp,
  size = 'md',
  className,
  style,
  label,
  id,
  'aria-label': ariaLabel,
  autoFocus,
  months: monthsProp = 1,
  sonEomneun: sonProp,
}: DatePickerProps) {
  const months = mode === 'date' ? Math.max(1, monthsProp) : 1;
  const { t, i18n } = useTranslation();
  // 월 고르기는 보통 필터라 비우지 않는다(날짜는 지우기 가능)
  const clearable = clearableProp ?? mode === 'date';
  const lang = i18n.language === 'zh' ? 'zh-CN' : i18n.language === 'en' ? 'en-US' : 'ko-KR';
  const autoId = useId();
  const btnId = id ?? (label ? autoId : undefined);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const nativeInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const cur = parse(value);
  const app = isFieldApp();
  const sonEomneun = sonProp ?? app;
  const native = useMediaQuery(TOUCH_PHONE_Q) && !app;
  /** 폰의 통인현장앱 — 화면 아래에서 올라오는 달력 */
  const sheet = useMediaQuery(PHONE_Q) && app;
  /** 머리의 연도·월을 눌러 바로 고르는 중 */
  const [pane, setPane] = useState<'main' | 'year' | 'month'>('main');
  const [yearBase, setYearBase] = useState(0);
  const today = new Date();
  // 보고 있는 달(날짜 모드) · 해(월 모드)
  const [view, setView] = useState(() => ({
    y: cur?.y ?? today.getFullYear(),
    m: cur?.m ?? today.getMonth(),
  }));
  /** 키보드로 옮겨 다니는 날 */
  const [focusDay, setFocusDay] = useState<string | null>(null);

  /** 기기 날짜 창 열기 — 지원하지 않는 브라우저는 포커스로 연다 */
  const openNative = () => {
    const el = nativeInput.current;
    try {
      if (el?.showPicker) el.showPicker();
      else el?.focus();
    } catch {
      el?.focus(); // 이미 열렸거나 막힌 브라우저 — 기본 동작에 맡긴다
    }
  };
  const openPicker = () => {
    if (disabled) return;
    if (native) return openNative(); // 이름(label)을 눌렀을 때도 기기 창으로
    const c = parse(value);
    if (months > 1) {
      // 오늘이 있는 달부터 — 고른 날이 그 범위 밖이면 고른 달부터
      const idx = (y: number, m: number) => y * 12 + m;
      const t0 = idx(today.getFullYear(), today.getMonth());
      const cv = c ? idx(c.y, c.m) : t0;
      setView(
        cv >= t0 && cv < t0 + months
          ? { y: today.getFullYear(), m: today.getMonth() }
          : { y: c!.y, m: c!.m },
      );
    } else setView({ y: c?.y ?? today.getFullYear(), m: c?.m ?? today.getMonth() });
    setFocusDay(mode === 'date' ? value || ymd(today) : null);
    setPane('main');
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  // 자리 잡기 — 입력칸 바로 아래, 화면 밖이면 위·왼쪽으로 당긴다
  useLayoutEffect(() => {
    if (!open || sheet) return;
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      if (!r) return;
      const w = pop.current?.offsetWidth ?? 280;
      const h = pop.current?.offsetHeight ?? 320;
      const below = r.bottom + 6 + h <= window.innerHeight - 8;
      const top = below ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
      const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, sheet, pane, view.y, view.m]);

  // 바깥을 누르면 닫는다
  useEffect(() => {
    if (!open || sheet) return; // 아래에서 올라오는 달력은 뒤 그늘을 눌러 닫는다
    const down = (e: MouseEvent) => {
      const n = e.target as Node;
      if (pop.current?.contains(n) || btn.current?.contains(n)) return;
      close(false);
    };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open, sheet]);

  const inRange = (v: string) =>
    (!min || v >= min.slice(0, v.length)) && (!max || v <= max.slice(0, v.length));
  const pick = (v: string) => {
    if (!inRange(v)) return;
    onChange(v);
    close();
  };

  const yearName = (y: number) =>
    new Intl.DateTimeFormat(lang, { year: 'numeric' }).format(new Date(y, 0, 1));
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2024, 0, 7 + i)));
  }, [lang]);
  const monthNames = useMemo(() => {
    const f = new Intl.DateTimeFormat(lang, { month: 'short' });
    return Array.from({ length: 12 }, (_, i) => f.format(new Date(2024, i, 1)));
  }, [lang]);

  // 달마다 6주(42칸) — 앞뒤 달의 날은 흐리게(여러 달이면 비운다)
  const panels = useMemo(
    () =>
      Array.from({ length: months }, (_, k) => {
        const first = new Date(view.y, view.m + k, 1);
        const y = first.getFullYear();
        const m = first.getMonth();
        const start = new Date(y, m, 1 - first.getDay());
        return {
          y,
          m,
          title: new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long' }).format(first),
          days: Array.from({ length: 42 }, (_, i) => {
            const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            return { d, v: ymd(d), out: d.getMonth() !== m };
          }),
        };
      }),
    [view.y, view.m, months, lang],
  );

  const shift = (n: number) =>
    setView((x) => {
      if (mode === 'month' || pane === 'month') return { ...x, y: x.y + n };
      const d = new Date(x.y, x.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  // 키보드 — 화살표로 날 옮기기, Enter 고르기, Esc 닫기, PageUp/Down 달 넘기기
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (mode !== 'date' || pane !== 'main' || !focusDay) return;
    const f = parse(focusDay)!;
    const move: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (e.key in move || e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const d =
        e.key === 'PageUp' || e.key === 'PageDown'
          ? new Date(f.y, f.m + (e.key === 'PageUp' ? -1 : 1), f.d)
          : new Date(f.y, f.m, f.d + move[e.key]);
      setFocusDay(ymd(d));
      const off = (d.getFullYear() - view.y) * 12 + d.getMonth() - view.m;
      if (off < 0 || off >= months) setView({ y: d.getFullYear(), m: d.getMonth() });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(focusDay);
    }
  };
  useEffect(() => {
    if (open) pop.current?.focus();
  }, [open]);

  const todayV = mode === 'month' ? ym(today.getFullYear(), today.getMonth()) : ymd(today);
  const shown = value ? value : '';

  const togglePane = (p: 'year' | 'month') => {
    setYearBase(view.y - 4);
    setPane((c) => (c === p ? 'main' : p));
  };
  const headBtn = (p: 'year' | 'month', text: string) => (
    <button
      key={p}
      type="button"
      className={styles.titleBtn}
      aria-expanded={pane === p}
      aria-label={`${text} — ${t(p === 'year' ? 'picker.pickYear' : 'picker.pickMonth')}`}
      onClick={() => togglePane(p)}
    >
      {text}
      <ChevronDown size={14} aria-hidden />
    </button>
  );
  /** 한 달(또는 한 해)짜리 달력의 머리 — 연도·월 고르기 + 앞뒤로 넘기기 */
  const head = (
    <div className={styles.head}>
      <span className={styles.titles}>
        {mode === 'month'
          ? headBtn('year', yearName(view.y))
          : (() => {
              const y = headBtn('year', yearName(view.y));
              const m = headBtn('month', monthNames[view.m]);
              return lang === 'en-US' ? [m, y] : [y, m];
            })()}
      </span>
      <span className={styles.nav}>
        {([-1, 1] as const).map((n) => (
          <button
            key={n}
            type="button"
            aria-label={t(n < 0 ? 'picker.prev' : 'picker.next')}
            onClick={() => (pane === 'year' ? setYearBase((b) => b + n * YEARS) : shift(n))}
          >
            {n < 0 ? <ChevronLeft size={app ? 22 : 16} /> : <ChevronRight size={app ? 22 : 16} />}
          </button>
        ))}
      </span>
    </div>
  );
  /** 연도 고르기 — 고르면 원래 보던 달력으로 */
  const yearGrid = (
    <div className={styles.months}>
      {Array.from({ length: YEARS }, (_, i) => yearBase + i).map((y) => (
        <button
          key={y}
          type="button"
          disabled={!inRange(String(y))}
          className={[
            styles.month,
            y === view.y ? styles.selected : '',
            y === today.getFullYear() ? styles.today : '',
          ].join(' ')}
          onClick={() => {
            setView((x) => ({ ...x, y }));
            setPane('main');
          }}
        >
          {yearName(y)}
        </button>
      ))}
    </div>
  );
  /** 월 고르기 — 월 모드에서는 값, 날짜 모드에서는 보고 있는 달 */
  const monthGrid = (on: string, choose: (v: string, i: number) => void) => (
    <div className={styles.months}>
      {monthNames.map((name, i) => {
        const v = ym(view.y, i);
        return (
          <button
            key={v}
            type="button"
            disabled={!inRange(v)}
            className={[
              styles.month,
              v === on ? styles.selected : '',
              v === ym(today.getFullYear(), today.getMonth()) ? styles.today : '',
            ].join(' ')}
            onClick={() => choose(v, i)}
          >
            {name}
          </button>
        );
      })}
    </div>
  );

  return (
    <span className={label ? styles.labeled : styles.bare}>
      {label && (
        <label htmlFor={btnId} className={styles.label}>
          {label}
        </label>
      )}
      <span className={`${styles.field} ${styles[size]} ${className ?? ''}`} style={style}>
        <button
          ref={btn}
          id={btnId}
          type="button"
          // date-picker__trigger: 앱별 규격(현장 앱 높이 등)을 덧입히는 고정 이름
          className={`date-picker__trigger ${styles.trigger} ${open ? styles.triggerOpen : ''}`}
          disabled={disabled}
          tabIndex={native ? -1 : undefined}
          aria-hidden={native && !disabled ? true : undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={
            ariaLabel ?? (mode === 'month' ? t('picker.pickMonth') : t('picker.pickDate'))
          }
          autoFocus={autoFocus}
          onClick={() => (open ? close() : openPicker())}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && !open) {
              e.preventDefault();
              openPicker();
            }
          }}
        >
          <span className={shown ? styles.value : styles.placeholder}>
            {shown || placeholder || (mode === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD')}
            {native && sonEomneun && mode === 'date' && cur && (
              <SonTag date={new Date(cur.y, cur.m, cur.d)} label={t('picker.son')} />
            )}
          </span>
          <CalendarDays size={15} className={styles.icon} aria-hidden />
        </button>
        {native && !disabled && (
          // 투명한 기기 날짜 입력을 칸 위에 덮는다 — 누르면 기기 창이 열린다
          <input
            ref={nativeInput}
            type={mode}
            className={styles.native}
            value={shown}
            min={min}
            max={max}
            aria-label={
              ariaLabel ?? (mode === 'month' ? t('picker.pickMonth') : t('picker.pickDate'))
            }
            onClick={openNative}
            onChange={(e) => {
              const v = e.target.value;
              // 아이폰은 min·max 밖의 날도 고를 수 있어 여기서 거른다
              if (v ? inRange(v) : clearable) onChange(v);
            }}
          />
        )}
      </span>
      {open &&
        createPortal(
          <>
            {sheet && (
              <div className={styles.backdrop} data-floating="" onClick={() => close(false)} />
            )}
            <div
              ref={pop}
              className={[styles.pop, app ? styles.app : '', sheet ? styles.sheet : ''].join(' ')}
              data-floating=""
              role="dialog"
              aria-label={mode === 'month' ? t('picker.pickMonth') : t('picker.pickDate')}
              tabIndex={-1}
              onKeyDown={onKey}
              style={
                sheet
                  ? undefined
                  : pos
                    ? { top: pos.top, left: pos.left }
                    : { visibility: 'hidden' }
              }
            >
              {months === 1 && head}
              {pane === 'year' ? (
                yearGrid
              ) : mode === 'month' ? (
                monthGrid(shown, pick)
              ) : pane === 'month' ? (
                monthGrid(ym(view.y, view.m), (_, m) => {
                  setView((x) => ({ ...x, m }));
                  setPane('main');
                })
              ) : (
                <div className={months > 1 ? styles.multi : undefined}>
                  {panels.map((pn, k) => (
                    <div key={`${pn.y}-${pn.m}`} className={styles.panel}>
                      {months > 1 && (
                        <div className={styles.head}>
                          {k === 0 && (
                            <button
                              type="button"
                              className={styles.navBtn}
                              aria-label={t('picker.prev')}
                              onClick={() => shift(-1)}
                            >
                              <ChevronLeft size={16} />
                            </button>
                          )}
                          <b>{pn.title}</b>
                          {k === months - 1 && (
                            <button
                              type="button"
                              className={styles.navBtn}
                              aria-label={t('picker.next')}
                              onClick={() => shift(1)}
                            >
                              <ChevronRight size={16} />
                            </button>
                          )}
                        </div>
                      )}
                      <div className={styles.grid} role="grid">
                        {weekdays.map((w, i) => (
                          <span
                            key={i}
                            className={`${styles.dow} ${i === 0 ? styles.sun : i === 6 ? styles.sat : ''}`}
                          >
                            {w}
                          </span>
                        ))}
                        {pn.days.map(({ d, v, out }) =>
                          out && months > 1 ? (
                            <span key={v} className={styles.blank} />
                          ) : (
                            <button
                              key={v}
                              type="button"
                              role="gridcell"
                              tabIndex={-1}
                              disabled={!inRange(v)}
                              aria-selected={v === shown}
                              title={sonEomneun && isSonEomneunNal(d) ? t('picker.son') : undefined}
                              className={[
                                styles.day,
                                out ? styles.out : '',
                                d.getDay() === 0 ? styles.sun : d.getDay() === 6 ? styles.sat : '',
                                v === todayV ? styles.today : '',
                                v === shown ? styles.selected : '',
                                v === focusDay ? styles.focused : '',
                                sonEomneun && isSonEomneunNal(d) ? styles.son : '',
                              ].join(' ')}
                              onClick={() => pick(v)}
                              onMouseEnter={() => setFocusDay(v)}
                            >
                              {d.getDate()}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className={styles.foot}>
                <button type="button" className={styles.footBtn} onClick={() => pick(todayV)}>
                  {mode === 'month' ? t('picker.thisMonth') : t('picker.today')}
                </button>
                {sonEomneun && mode === 'date' && (
                  <span className={styles.sonKey}>
                    <i /> {t('picker.son')}
                  </span>
                )}
                {clearable && (
                  <button
                    type="button"
                    className={`${styles.footBtn} ${styles.footMuted}`}
                    onClick={() => {
                      onChange('');
                      close();
                    }}
                  >
                    {t('picker.clear')}
                  </button>
                )}
              </div>
            </div>
          </>,
          document.body,
        )}
    </span>
  );
}
