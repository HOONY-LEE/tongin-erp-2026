import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CalendarX,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Search,
  X,
} from 'lucide-react';
import { tDyn } from '@web/i18n';
import { isSonEomneunNal } from '@web/lib/sonEomneunNal';
import { PageSkeleton } from '@web/components/ui';
import c from './calendar.module.css';

/**
 * 통인 FIELD 캘린더 — 옛 플래너 앱(전자계약시스템)의 캘린더와 같은 모양·동작.
 *  - 일간·주간·월간, 날짜 종류(상담·작업·접수) 켜고 끄기, 손없는 날, 고객 검색
 *  - 월간·주간은 화면 아래 끝까지 채우고, 칸에 들어가는 만큼 보여 준 뒤 '+n건 더보기'
 *  - 날짜 칸을 누르면 그날 일간으로, 일정을 누르면 그 건으로
 *  - 폰은 한 줄 도구(‹ 2026.12 › 오늘 … 검색·필터·보기)와 애플 캘린더 같은 작은 월간
 */

export interface CalKind {
  key: string;
  label: string;
  /** 점·막대·칩 색 */
  color: string;
  /** 옅은 바탕 위 글자색(밝은 화면 / 어두운 화면) */
  ink: string;
  inkDark: string;
}

export interface CalEvent {
  /** 같은 건이 종류마다 여러 번 올라올 수 있어 key는 id+kind로 만든다 */
  id: string;
  /** YYYY-MM-DD */
  date: string;
  kind: string;
  name: string;
  /** 일간 목록 둘째 줄(연락처 · 날짜들) */
  sub?: string;
  statusLabel?: string;
  statusColor?: string;
  canceled?: boolean;
  /** 검색 대상(이름 말고 더 — 연락처 등) */
  searchText?: string;
  onOpen: () => void;
}

type View = 'day' | 'week' | 'month';
const VIEWS: View[] = ['day', 'week', 'month'];

/** 취소된 건은 종류와 상관없이 회색으로 흐리게 */
const CANCELED_TONE = { color: '#9BAABB', ink: '#6B7280', inkDark: '#9CA3AF' };

const MOBILE_Q = '(max-width: 767px)';
function useIsMobile() {
  const [m, setM] = useState(() => window.matchMedia(MOBILE_Q).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_Q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return m;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfWeek = (d: Date) => addDays(d, -d.getDay());
const dowName = (i: number) => tDyn(`misc2.dow.${i}`, '');
const dowClass = (i: number) => (i === 0 ? c.sun : i === 6 ? c.sat : '');

/** 네모 체크박스 + 글자 */
function CheckItem({
  checked,
  onChange,
  label,
  color,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  color?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      className={c.check}
      onClick={() => onChange(!checked)}
    >
      <span className={c.checkBox} data-on={checked}>
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      {color && <span className={c.dot} style={{ background: color }} />}
      {label}
    </button>
  );
}

/** 눌러서 여는 작은 메뉴(바깥을 누르면 닫힌다) */
function Dropdown({
  button,
  label,
  children,
}: {
  button: ReactNode;
  label: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
  return (
    <div ref={ref} className={c.dropWrap}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        className={c.dropBtn}
        onClick={() => setOpen((v) => !v)}
      >
        {button}
      </button>
      {open && <div className={c.dropMenu}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function loadPrefs(key: string): { view?: View; kinds?: string[]; showSon?: boolean } {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {};
  }
}

export function FieldCalendar({
  kinds,
  defaultKinds,
  events,
  loading,
  prefKey,
  searchPlaceholder,
  dayOrder,
}: {
  kinds: CalKind[];
  /** 처음 열 때 켜 둘 종류 */
  defaultKinds: string[];
  events: CalEvent[];
  loading: boolean;
  /** 보기·필터를 기억할 저장 이름 */
  prefKey: string;
  searchPlaceholder: string;
  /** 하루 안 순서(기본: kinds 순서) — 옛 앱은 작업 → 상담 → 접수 */
  dayOrder?: string[];
}) {
  const { t } = useTranslation();
  const prefs = useMemo(() => loadPrefs(prefKey), [prefKey]);
  const [view, setView] = useState<View>(
    prefs.view && VIEWS.includes(prefs.view) ? prefs.view : 'month',
  );
  const [cursor, setCursor] = useState(() => new Date());
  const [on, setOn] = useState<string[]>(
    Array.isArray(prefs.kinds)
      ? prefs.kinds.filter((k) => kinds.some((x) => x.key === k))
      : defaultKinds,
  );
  const [showSon, setShowSon] = useState(prefs.showSon === true);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ view, kinds: on, showSon }));
    } catch {
      /* 저장 못 해도 화면은 그대로 */
    }
  }, [prefKey, view, on, showSon]);

  const kindOf = useMemo(() => Object.fromEntries(kinds.map((k) => [k.key, k])), [kinds]);
  const order = useMemo(
    () => Object.fromEntries((dayOrder ?? kinds.map((k) => k.key)).map((k, i) => [k, i])),
    [kinds, dayOrder],
  );

  /** 날짜 → 그날 일정(종류 순서 → 이름순) */
  const byDay = useMemo(() => {
    const kw = search.trim().toLowerCase();
    const digits = kw.replace(/\D/g, '');
    const map = new Map<string, CalEvent[]>();
    for (const ev of events) {
      if (!on.includes(ev.kind)) continue;
      if (kw) {
        const hay = `${ev.name} ${ev.searchText ?? ''}`.toLowerCase();
        const hit =
          hay.includes(kw) ||
          (digits.length >= 3 && (ev.searchText ?? '').replace(/\D/g, '').includes(digits));
        if (!hit) continue;
      }
      map.set(ev.date, [...(map.get(ev.date) ?? []), ev]);
    }
    map.forEach((list) =>
      list.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name)),
    );
    return map;
  }, [events, on, search, order]);
  const eventsOn = (d: Date) => byDay.get(keyOf(d)) ?? [];

  const move = (dir: number) =>
    setCursor((cur) =>
      view === 'month'
        ? new Date(cur.getFullYear(), cur.getMonth() + dir, 1)
        : addDays(cur, view === 'week' ? dir * 7 : dir),
    );
  const openDay = (d: Date) => {
    setCursor(d);
    setView('day');
  };

  const ymd = (d: Date) => `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`;
  /** 제목 — 월간 "2026년 12월", 주간 "2026.12.06 – 12", 일간 "2026.12.11 (금)" */
  const title = (() => {
    if (view === 'month')
      return t('plan.cal.title', { v0: cursor.getFullYear(), v1: cursor.getMonth() + 1 });
    if (view === 'day') return `${ymd(cursor)} (${dowName(cursor.getDay())})`;
    const s = startOfWeek(cursor);
    const e = addDays(s, 6);
    const end =
      s.getFullYear() !== e.getFullYear()
        ? ymd(e)
        : s.getMonth() !== e.getMonth()
          ? `${p2(e.getMonth() + 1)}.${p2(e.getDate())}`
          : p2(e.getDate());
    return `${ymd(s)} – ${end}`;
  })();
  /** 폰 제목은 더 짧게 — "2026.12", "12.06 – 12", "12.11 (금)" */
  const mobileTitle = (() => {
    if (view === 'month') return `${cursor.getFullYear()}.${p2(cursor.getMonth() + 1)}`;
    if (view === 'day')
      return `${p2(cursor.getMonth() + 1)}.${p2(cursor.getDate())} (${dowName(cursor.getDay())})`;
    const s = startOfWeek(cursor);
    const e = addDays(s, 6);
    return `${p2(s.getMonth() + 1)}.${p2(s.getDate())} – ${
      s.getMonth() === e.getMonth() ? p2(e.getDate()) : `${p2(e.getMonth() + 1)}.${p2(e.getDate())}`
    }`;
  })();

  /** 지금 보이는 기간의 일정 수 */
  const rangeCount = useMemo(() => {
    let from: Date;
    let days: number;
    if (view === 'day') [from, days] = [cursor, 1];
    else if (view === 'week') [from, days] = [startOfWeek(cursor), 7];
    else {
      from = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    }
    let n = 0;
    for (let i = 0; i < days; i++) n += byDay.get(keyOf(addDays(from, i)))?.length ?? 0;
    return n;
  }, [byDay, view, cursor]);

  /* 월간·주간은 달력이 화면 아래 끝까지 — 남은 높이를 다 쓴다(폰 주간은 날짜별 목록이라 내용만큼) */
  const fillRef = useRef<HTMLDivElement>(null);
  const [fillH, setFillH] = useState(0);
  const fills = !loading && (view === 'month' || (view === 'week' && !isMobile));
  useLayoutEffect(() => {
    const el = fillRef.current;
    if (!el || !fills) {
      setFillH(0);
      return;
    }
    const update = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const main = el.closest('main');
      const bottom = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      setFillH(Math.max(isMobile ? 360 : 480, Math.floor(window.innerHeight - top - bottom)));
    };
    update();
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    if (el.previousElementSibling) ro.observe(el.previousElementSibling);
    return () => {
      window.removeEventListener('resize', update);
      ro.disconnect();
    };
  }, [fills, isMobile]);

  const toggle = (k: string) =>
    setOn((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
  const viewLabel = (v: View) => t(`plan.cal.view.${v}`);
  const toneOf = (ev: CalEvent) =>
    ev.canceled ? { ...kindOf[ev.kind], ...CANCELED_TONE } : kindOf[ev.kind];

  return (
    <div className={c.page}>
      {/* 위쪽 도구 — 달력 높이를 잴 때 이 묶음의 크기 변화를 지켜본다 */}
      <div>
        {/* 폰 — 한 줄로: ‹ 2026.12 › 오늘 … 검색 · 필터 · 보기 */}
        <div className={c.barPhone}>
          <button
            type="button"
            className={c.iconSm}
            onClick={() => move(-1)}
            aria-label={t('plan.cal.prev')}
          >
            <ChevronLeft size={20} />
          </button>
          <h2 className={c.titlePhone} data-small={view !== 'month'}>
            {mobileTitle}
          </h2>
          <button
            type="button"
            className={c.iconSm}
            onClick={() => move(1)}
            aria-label={t('plan.cal.next')}
          >
            <ChevronRight size={20} />
          </button>
          <button type="button" className={c.todaySm} onClick={() => setCursor(new Date())}>
            {t('plan.cal.today')}
          </button>
          <div className={c.barRight}>
            <button
              type="button"
              className={c.squareBtn}
              data-active={!!search.trim()}
              aria-label={t('plan.cal.search')}
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen((v) => !v)}
            >
              <Search size={18} />
            </button>
            <Dropdown label={t('plan.cal.filter')} button={<ListFilter size={18} />}>
              {() => (
                <div className={c.dropChecks}>
                  {kinds.map((k) => (
                    <CheckItem
                      key={k.key}
                      checked={on.includes(k.key)}
                      onChange={() => toggle(k.key)}
                      label={k.label}
                      color={k.color}
                    />
                  ))}
                  <span className={c.dropLine} />
                  <CheckItem checked={showSon} onChange={setShowSon} label={t('plan.cal.son')} />
                </div>
              )}
            </Dropdown>
            <Dropdown
              label={t('plan.cal.viewLabel')}
              button={
                <>
                  {viewLabel(view)}
                  <ChevronDown size={16} className={c.muted} />
                </>
              }
            >
              {(close) =>
                VIEWS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={c.dropItem}
                    data-on={view === v}
                    onClick={() => {
                      setView(v);
                      close();
                    }}
                  >
                    {viewLabel(v)}
                    {view === v && <Check size={16} />}
                  </button>
                ))
              }
            </Dropdown>
          </div>
        </div>
        {searchOpen && (
          <div className={c.searchPhone}>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder={searchPlaceholder}
              autoFocus
            />
          </div>
        )}

        {/* 태블릿 — 2026년 12월 ‹ › 오늘 · 일정 n건 … 손없는 날 · 일간/주간/월간 */}
        <div className={c.barWide}>
          <h2 className={c.title}>{title}</h2>
          <div className={c.navBtns}>
            <button
              type="button"
              className={c.iconMd}
              onClick={() => move(-1)}
              aria-label={t('plan.cal.prev')}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className={c.iconMd}
              onClick={() => move(1)}
              aria-label={t('plan.cal.next')}
            >
              <ChevronRight size={20} />
            </button>
            <button type="button" className={c.todayMd} onClick={() => setCursor(new Date())}>
              {t('plan.cal.today')}
            </button>
          </div>
          {!loading && <span className={c.count}>{t('plan.cal.countN', { v0: rangeCount })}</span>}
          <div className={c.barEnd}>
            <CheckItem checked={showSon} onChange={setShowSon} label={t('plan.cal.son')} />
            <div role="tablist" aria-label={t('plan.cal.viewLabel')} className={c.viewTabs}>
              {VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  className={c.viewTab}
                  onClick={() => setView(v)}
                >
                  {viewLabel(v)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 태블릿 — 검색 + 오른쪽에 날짜 종류 */}
        <div className={c.searchWide}>
          <SearchBox value={search} onChange={setSearch} placeholder={searchPlaceholder} />
          {kinds.length > 1 && (
            <div className={c.kindChips}>
              {kinds.map((k) => {
                const active = on.includes(k.key);
                return (
                  <button
                    key={k.key}
                    type="button"
                    aria-pressed={active}
                    className={c.kindChip}
                    onClick={() => toggle(k.key)}
                    style={
                      active
                        ? {
                            background: `${k.color}22`,
                            borderColor: `${k.color}55`,
                            color: k.color,
                          }
                        : undefined
                    }
                  >
                    <span
                      className={c.dot}
                      style={{ background: active ? k.color : 'var(--ark-color-gray-300)' }}
                    />
                    {k.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div ref={fillRef} style={fillH ? { height: fillH } : undefined}>
        {loading ? (
          <PageSkeleton cards={2} />
        ) : view === 'month' ? (
          <MonthView
            cursor={cursor}
            height={fillH}
            mobile={isMobile}
            showSon={showSon}
            eventsOn={eventsOn}
            onOpenDay={openDay}
            toneOf={toneOf}
          />
        ) : view === 'week' ? (
          <WeekView
            cursor={cursor}
            height={fillH}
            showSon={showSon}
            eventsOn={eventsOn}
            onOpenDay={openDay}
            toneOf={toneOf}
          />
        ) : (
          <DayView events={eventsOn(cursor)} toneOf={toneOf} />
        )}
      </div>
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <label className={c.searchBox}>
      <Search size={19} className={c.muted} />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <button
          type="button"
          className={c.clearBtn}
          onClick={() => onChange('')}
          aria-label={t('plan.cal.clear')}
        >
          <X size={16} />
        </button>
      )}
    </label>
  );
}

type Tone = CalKind;
interface ViewProps {
  cursor: Date;
  /** 달력이 채울 높이(0이면 내용만큼) */
  height: number;
  showSon: boolean;
  eventsOn: (d: Date) => CalEvent[];
  onOpenDay: (d: Date) => void;
  toneOf: (ev: CalEvent) => Tone;
}

/** 날짜 숫자 — 손없는 날 표시가 켜져 있으면 손없는 날은 주황 원에 흰 숫자 */
function DayNum({ d, showSon, mobile }: { d: Date; showSon: boolean; mobile?: boolean }) {
  const son = showSon && isSonEomneunNal(d);
  return (
    <span
      className={`${c.num} ${mobile ? c.numPhone : ''} ${son ? c.numSon : dowClass(d.getDay())}`}
    >
      {d.getDate()}
    </span>
  );
}

/** 한 줄 일정 — 왼쪽 얇은 종류 색 막대 + 색 있는 "[작업]" + 이름 */
function EventChip({ ev, tone, compact }: { ev: CalEvent; tone: Tone; compact?: boolean }) {
  return (
    <button
      type="button"
      className={`${c.chip} ${compact ? c.chipCompact : ''}`}
      data-canceled={!!ev.canceled}
      title={`${tone.label} · ${ev.name}${ev.statusLabel ? ` · ${ev.statusLabel}` : ''}`}
      style={{ ['--ink' as string]: tone.ink, ['--ink-dark' as string]: tone.inkDark }}
      onClick={(e) => {
        e.stopPropagation();
        ev.onOpen();
      }}
    >
      <span className={c.chipBar} style={{ background: tone.color }} />
      <span className={c.chipText}>
        <span className={c.chipKind}>[{tone.label}]</span> {ev.name}
      </span>
    </button>
  );
}

/** 월간 — 칸 안에 일정. 폰은 애플 캘린더처럼 선만 남기고 작은 글씨로, 칸을 누르면 그날 일간 */
function MonthView({
  cursor,
  height,
  mobile,
  showSon,
  eventsOn,
  onOpenDay,
  toneOf,
}: ViewProps & { mobile: boolean }) {
  const { t } = useTranslation();
  const todayKey = keyOf(new Date());
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = startOfWeek(first);
  const weeks = Math.ceil(
    (first.getDay() + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7,
  );
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  /* 칸 높이에 들어가는 만큼 보여 주고 넘치면 마지막 줄을 '+n'으로
     (태블릿: 한 줄 24px + 간격 2px, 폰: 한 줄 16px + 간격 1px) — 글자 크기 설정만큼 줄 높이도 커진다 */
  const scale =
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--font-scale')) || 1;
  const headH = mobile ? 28 : 37;
  const cellH = height ? (height - 2 - headH) / weeks : 0;
  const slots = !cellH
    ? 3
    : mobile
      ? Math.max(1, Math.floor((cellH - 4 - 22 * scale - 2 + 1) / (17 * scale)))
      : Math.max(1, Math.floor((cellH - 12 - 24 * scale - 4 + 2) / (26 * scale)));

  return (
    <div className={c.month} data-phone={mobile}>
      <div className={c.monthHead} style={{ height: headH }}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className={`${c.dow} ${dowClass(i)}`}>
            {dowName(i)}
          </div>
        ))}
      </div>
      <div
        className={c.monthGrid}
        style={height ? { gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` } : undefined}
      >
        {days.map((d, i) => {
          const evs = eventsOn(d);
          const shown = evs.length > slots ? slots - 1 : evs.length;
          const key = keyOf(d);
          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              className={c.cell}
              data-first-col={i % 7 === 0}
              data-first-row={i < 7}
              data-out={d.getMonth() !== cursor.getMonth()}
              data-today={key === todayKey}
              onClick={() => onOpenDay(d)}
              onKeyDown={(e) => e.key === 'Enter' && onOpenDay(d)}
            >
              <DayNum d={d} showSon={showSon} mobile={mobile} />
              {mobile ? (
                <>
                  {evs.slice(0, shown).map((ev) => {
                    const tone = toneOf(ev);
                    return (
                      <span
                        key={`${ev.id}-${ev.kind}`}
                        className={c.mini}
                        data-canceled={!!ev.canceled}
                      >
                        <span className={c.miniBar} style={{ background: tone.color }} />
                        <span className={c.miniText}>{ev.name || t('plan.cal.noName')}</span>
                      </span>
                    );
                  })}
                  {evs.length > shown && <span className={c.miniMore}>+{evs.length - shown}</span>}
                </>
              ) : (
                <div className={c.chips}>
                  {evs.slice(0, shown).map((ev) => (
                    <EventChip key={`${ev.id}-${ev.kind}`} ev={ev} tone={toneOf(ev)} compact />
                  ))}
                  {evs.length > shown && (
                    <button
                      type="button"
                      className={c.more}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDay(d);
                      }}
                    >
                      {t('plan.cal.moreN', { v0: evs.length - shown })}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 주간 — 태블릿은 7칸, 폰은 날짜별로 위아래 */
function WeekView({ cursor, height, showSon, eventsOn, onOpenDay, toneOf }: ViewProps) {
  const { t } = useTranslation();
  const todayKey = keyOf(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
  return (
    <div className={c.week} data-fill={!!height}>
      {days.map((d, i) => {
        const evs = eventsOn(d);
        return (
          <section
            key={keyOf(d)}
            className={c.weekCol}
            data-first={i === 0}
            data-today={keyOf(d) === todayKey}
          >
            <button type="button" className={c.weekHead} onClick={() => onOpenDay(d)}>
              <span
                className={showSon && isSonEomneunNal(d) ? c.sonText : dowClass(i)}
                style={{ fontWeight: 700 }}
              >
                {dowName(i)}({d.getDate()})
              </span>
            </button>
            <div className={c.weekBody}>
              {evs.length === 0 ? (
                <span className={c.weekNone}>{t('plan.cal.none')}</span>
              ) : (
                evs.map((ev) => <EventChip key={`${ev.id}-${ev.kind}`} ev={ev} tone={toneOf(ev)} />)
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** 일간 — 그날 일정을 한 줄씩 자세히 */
function DayView({ events, toneOf }: { events: CalEvent[]; toneOf: (ev: CalEvent) => Tone }) {
  const { t } = useTranslation();
  if (!events.length)
    return (
      <div className={c.empty}>
        <span className={c.emptyIcon}>
          <CalendarX size={26} />
        </span>
        <div className={c.emptyTitle}>{t('plan.cal.emptyDay')}</div>
        <div className={c.muted}>{t('plan.cal.emptyDayHint')}</div>
      </div>
    );
  return (
    <div className={c.dayList}>
      {events.map((ev) => {
        const tone = toneOf(ev);
        return (
          <button
            key={`${ev.id}-${ev.kind}`}
            type="button"
            className={c.dayRow}
            data-canceled={!!ev.canceled}
            style={{ boxShadow: `inset 4px 0 0 ${tone.color}` }}
            onClick={ev.onOpen}
          >
            <span
              className={c.dayKind}
              style={{ background: `${tone.color}22`, color: tone.color }}
            >
              {tone.label}
            </span>
            <span className={c.dayMain}>
              <span className={c.dayName}>{ev.name || t('plan.cal.noName')}</span>
              {ev.sub && <span className={c.daySub}>{ev.sub}</span>}
            </span>
            {ev.statusLabel && (
              <span className={c.dayStatus}>
                <span className={c.dot} style={{ background: ev.statusColor ?? '#9BAABB' }} />
                {ev.statusLabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
