import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { tDyn } from '@web/i18n';
import { isSonEomneunNal } from '@web/lib/sonEomneunNal';
import { usePlanner } from './PlannerData';
import { fullAddr, timeLabel, todayKey, type PlannerLead } from './plannerTypes';
import s from './planner.module.css';

type Kind = 'visit' | 'move';
/** 옛 앱과 같은 색 — 방문(상담) 주황, 이사(작업) 파랑 */
const KIND_COLOR: Record<Kind, string> = { visit: '#f0692a', move: '#3a6ff0' };
interface Ev {
  kind: Kind;
  lead: PlannerLead;
  time: string | null;
}

/** 그 달을 덮는 6주(일요일 시작) */
function monthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from(
    { length: 42 },
    (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
}

/** 캘린더 — 내 접수의 방문일·이사일. 날짜를 누르면 그날 일정이 옆(폰은 아래)에 나온다 */
export default function PlannerCalendar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { leads } = usePlanner();
  const today = todayKey();
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [selected, setSelected] = useState(today);
  const [show, setShow] = useState<Record<Kind, boolean>>({ visit: true, move: true });
  const [son, setSon] = useState(false);

  const byDay = useMemo(() => {
    const map = new Map<string, Ev[]>();
    const push = (key: string, ev: Ev) => map.set(key, [...(map.get(key) ?? []), ev]);
    for (const l of leads ?? []) {
      if (l.status === 'CANCELED') continue;
      if (show.visit && l.visitDate)
        push(l.visitDate, { kind: 'visit', lead: l, time: l.visitTime });
      if (show.move && l.moveDate) push(l.moveDate, { kind: 'move', lead: l, time: null });
    }
    for (const list of map.values())
      list.sort(
        (a, b) =>
          a.kind.localeCompare(b.kind) * -1 || (a.time ?? '99').localeCompare(b.time ?? '99'),
      );
    return map;
  }, [leads, show]);

  const cells = useMemo(() => monthCells(cursor.y, cursor.m), [cursor]);
  const move = (n: number) =>
    setCursor((c) => {
      const d = new Date(c.y, c.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const goToday = () => {
    const d = new Date();
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
    setSelected(today);
  };

  const dayEvents = byDay.get(selected) ?? [];
  const [sy, sm, sd] = selected.split('-').map(Number);
  const selectedDate = new Date(sy, sm - 1, sd);

  return (
    <>
      <h1 className={s.pageTitle}>{t('plan.nav.calendar')}</h1>
      <div className={s.calHead}>
        <h2 className={s.calTitle}>{t('plan.cal.title', { v0: cursor.y, v1: cursor.m + 1 })}</h2>
        <button
          type="button"
          className={s.iconBtn}
          onClick={() => move(-1)}
          aria-label={t('plan.cal.prev')}
        >
          <ChevronLeft size={24} />
        </button>
        <button
          type="button"
          className={s.iconBtn}
          onClick={() => move(1)}
          aria-label={t('plan.cal.next')}
        >
          <ChevronRight size={24} />
        </button>
        <button type="button" className={s.btn} style={{ minHeight: 44 }} onClick={goToday}>
          {t('plan.cal.today')}
        </button>
        <span className={s.spacer} />
        <div className={s.segs}>
          {(['visit', 'move'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={s.seg}
              aria-pressed={show[k]}
              onClick={() => setShow((v) => ({ ...v, [k]: !v[k] }))}
            >
              <span className={s.dot} style={{ background: KIND_COLOR[k] }} />
              {t(`plan.cal.${k}`)}
            </button>
          ))}
          <button
            type="button"
            className={s.seg}
            aria-pressed={son}
            onClick={() => setSon((v) => !v)}
          >
            {t('plan.cal.son')}
          </button>
        </div>
      </div>

      <div className={s.calLayout}>
        <div className={s.calGrid}>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <div key={d} className={`${s.calDow} ${d === 0 ? s.sun : d === 6 ? s.sat : ''}`}>
              {tDyn(`misc2.dow.${d}`, '')}
            </div>
          ))}
          {cells.map((d) => {
            const key = todayKey(d);
            const evs = byDay.get(key) ?? [];
            const dow = d.getDay();
            return (
              <button
                key={key}
                type="button"
                className={s.calCell}
                data-out={d.getMonth() !== cursor.m}
                aria-pressed={key === selected}
                onClick={() => setSelected(key)}
              >
                <span className={`${s.calNum} ${dow === 0 ? s.sun : dow === 6 ? s.sat : ''}`}>
                  <span className={key === today ? s.calToday : undefined}>{d.getDate()}</span>
                  {son && isSonEomneunNal(d) && (
                    <span className={s.calSon}>{t('plan.cal.son')}</span>
                  )}
                </span>
                {evs.slice(0, 2).map((e, i) => (
                  <span key={i} className={s.calEvent} style={{ background: KIND_COLOR[e.kind] }}>
                    {e.lead.customerName}
                  </span>
                ))}
                {evs.length > 2 && (
                  <span className={s.calMore}>{t('plan.cal.more', { v0: evs.length - 2 })}</span>
                )}
                <span className={s.calDots}>
                  {evs.slice(0, 4).map((e, i) => (
                    <span
                      key={i}
                      className={s.dot}
                      style={{ background: KIND_COLOR[e.kind], width: 6, height: 6 }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        <section className={s.card}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>
              {t('plan.cal.dayTitle', {
                v0: sm,
                v1: sd,
                v2: tDyn(`misc2.dow.${selectedDate.getDay()}`, ''),
              })}{' '}
              <span className={s.count}>{dayEvents.length}</span>
            </h2>
          </div>
          {dayEvents.length ? (
            <div className={s.agenda}>
              {dayEvents.map((e, i) => (
                <button
                  key={i}
                  type="button"
                  className={s.agendaRow}
                  onClick={() => navigate(`/leads/${e.lead.id}`)}
                >
                  <span className={s.badge} style={{ background: KIND_COLOR[e.kind] }}>
                    {t(`plan.cal.${e.kind}`)}
                  </span>
                  <span className={s.agendaBody}>
                    <div className={s.agendaName}>
                      {e.lead.customerName}
                      {e.time ? ` · ${timeLabel(e.time)}` : ''}
                    </div>
                    <div className={s.agendaAddr}>
                      {fullAddr(e.lead.fromAddr, e.lead.fromAddrDetail)}
                    </div>
                  </span>
                  <ChevronRight size={20} className={s.muted} />
                </button>
              ))}
            </div>
          ) : (
            <div className={s.muted}>{t('plan.cal.none')}</div>
          )}
        </section>
      </div>
    </>
  );
}
