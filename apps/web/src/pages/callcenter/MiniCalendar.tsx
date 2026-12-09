import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Search } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useToast } from '../../components/ui';
import { fmtDateTime } from '../../lib/dateFormat';
import {
  monthGrid,
  shiftMonth,
  thisMonth,
  today,
  useClosureRights,
  useClosures,
} from '../../components/closure/useClosures';
import styles from '../callcenter.module.css';

type Status = 'CLOSED' | 'OPEN';
const LABEL: Record<Status, string> = {
  CLOSED: i18n.t('cc.cal.CLOSED'),
  OPEN: i18n.t('cc.cal.OPEN'),
};

/**
 * 상담 콘솔 오른쪽 위 — 아주 작은 이사일 마감 달력(늘 6주라 높이가 바뀌지 않는다).
 * 마감·오늘을 색으로(토요일 파랑·일요일 빨강), 마우스를 올리면 상태와 이사 건수.
 * 날짜를 누르면 작은 메뉴로 마감 / 여유를 바꾼다(본사는 전체, 지점은 자기 지점).
 * 오른쪽 위 아이콘은 마감 캘린더를 새 창으로.
 */
export function MiniCalendar() {
  const { t } = useTranslation();
  const toast = useToast();
  const { hq, ownOrgId, branches, canEdit } = useClosureRights();
  const unrestricted = hq;
  const [ym, setYm] = useState(thisMonth);
  // 볼 지점 — 위 지점 이름을 눌러 검색해 바꾼다. 본사는 출발지 주소로 자동, 지점은 처음엔 자기 지점
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  /** 주소로 자동으로 고른 지역(시·군·구) — 사람이 고르면 비운다 */
  const [auto, setAuto] = useState<string | null>(null);
  const target = picked === undefined ? (hq ? null : ownOrgId || null) : picked;
  const { data, reload } = useClosures(ym, target);
  const [pickOpen, setPickOpen] = useState(false);
  const [q, setQ] = useState('');
  const pickRef = useRef<HTMLDivElement>(null);
  const targetName = target
    ? (branches.find((b) => b.id === target)?.name ?? '')
    : t('terr.calAll');
  const [menu, setMenu] = useState<{ date: string; x: number; y: number } | null>(null);
  const todayKey = today();
  const [y, m] = ym.split('-').map(Number);
  // 마감 걸기·풀기 — 본사 직원·본부장은 모든 지점, 지점장은 자기 지점(누가 했는지는 기록에 남는다)
  const editable = canEdit(target);

  // 지점 고르기 창 — 바깥을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!pickOpen) return;
    const close = (e: MouseEvent) => {
      if (!pickRef.current?.contains(e.target as Node)) setPickOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setPickOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', key);
    };
  }, [pickOpen]);
  const choose = (id: string | null) => {
    setPicked(id);
    setAuto(null);
    setPickOpen(false);
    setQ('');
  };
  const found = branches.filter((b) => !q.trim() || b.name.includes(q.trim()));
  // 상담 화면이 알려 주는 지역으로 담당 지점 달력을 연다(지점 관리 > 담당 영역)
  //  · 출발지를 넣으면 { sido, sigungu } → 서버에서 담당 지점을 찾는다
  //  · 전화한 고객의 주소를 알면 { orgUnitId, sido, sigungu } → 바로
  //  · 새 콜인데 주소를 모르면 {} → 자동으로 골랐던 것만 전체로 되돌린다
  useEffect(() => {
    if (!unrestricted) return;
    let seq = 0;
    const on = (e: Event) => {
      const d =
        (e as CustomEvent<{ sido?: string; sigungu?: string; orgUnitId?: string }>).detail ?? {};
      const my = ++seq;
      if (!d.sido || !d.sigungu) {
        setAuto((was) => {
          if (was) setPicked(null);
          return null;
        });
        return;
      }
      const region = `${d.sido} ${d.sigungu}`;
      if (d.orgUnitId) {
        setPicked(d.orgUnitId);
        setAuto(region);
        return;
      }
      void api<{ orgUnitId: string } | null>(
        `/branch-territories/resolve?sido=${encodeURIComponent(d.sido)}&sigungu=${encodeURIComponent(d.sigungu)}`,
      )
        .then((r) => {
          if (my !== seq || !r?.orgUnitId) return;
          setPicked(r.orgUnitId);
          setAuto(region);
        })
        .catch(() => undefined);
    };
    window.addEventListener('tongin:intake-region', on);
    return () => window.removeEventListener('tongin:intake-region', on);
  }, [unrestricted]);

  // 바깥을 누르거나 Esc면 메뉴를 닫는다
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('click', close);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', key);
    };
  }, [menu]);

  const statusOf = (date: string): Status => {
    // 지점을 보면 그 지점 마감 + 전체 마감
    const mine = data?.closures.find(
      (x) =>
        x.date === date &&
        ((x.orgUnitId ?? null) === target || (target !== null && x.orgUnitId === null)),
    );
    return mine ? 'CLOSED' : 'OPEN';
  };
  const setStatus = async (date: string, status: Status) => {
    setMenu(null);
    try {
      await api('/move-closures/status', {
        method: 'POST',
        body: JSON.stringify({ date, orgUnitId: target, status }),
      });
      await reload();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('cc.changeFailed') });
    }
  };

  return (
    <section className={`${styles.card} ${styles.paneCard} ${styles.miniCal}`}>
      <div className={`${styles.paneHead} ${styles.miniHead}`}>
        <b>{t('cc.yearMonth', { v0: y, v1: m })}</b>
        <button
          type="button"
          aria-label={t('cc.prevMonth')}
          onClick={() => setYm(shiftMonth(ym, -1))}
        >
          <ChevronLeft size={15} />
        </button>
        <button
          type="button"
          aria-label={t('cc.nextMonth')}
          onClick={() => setYm(shiftMonth(ym, 1))}
        >
          <ChevronRight size={15} />
        </button>
        <div className={styles.miniPick} ref={pickRef}>
          <button
            type="button"
            className={styles.miniPickBtn}
            title={t('cc.pickBranch')}
            onClick={() => setPickOpen((o) => !o)}
          >
            <span>{targetName}</span>
            <ChevronDown size={13} />
          </button>
          {pickOpen && (
            <div className={styles.miniPickPop} role="listbox">
              <label className={styles.miniPickSearch}>
                <Search size={13} />
                <input
                  autoFocus
                  value={q}
                  placeholder={t('terr.calPick')}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <div className={styles.miniPickList}>
                {!q.trim() && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={target === null}
                    onClick={() => choose(null)}
                  >
                    {t('terr.calAll')}
                    {target === null && <Check size={13} />}
                  </button>
                )}
                {found.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="option"
                    aria-selected={target === b.id}
                    onClick={() => choose(b.id)}
                  >
                    {b.name}
                    {b.id === ownOrgId && <small>{t('cc.myBranch')}</small>}
                    {target === b.id && <Check size={13} />}
                  </button>
                ))}
                {!found.length && <p>{t('ui.noMatch')}</p>}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          className={styles.miniMore}
          aria-label={t('cc.openClosureAria')}
          title={t('cc.openClosure')}
          onClick={() => window.open('/closures', '_blank', 'noopener')}
        >
          <ExternalLink size={14} />
        </button>
      </div>
      {auto && picked && (
        <div className={styles.miniAuto} title={auto}>
          {t('terr.calAutoAt', { v0: auto })}
        </div>
      )}
      <div className={styles.miniGrid}>
        {[
          t('cc.dow.0'),
          t('cc.dow.1'),
          t('cc.dow.2'),
          t('cc.dow.3'),
          t('cc.dow.4'),
          t('cc.dow.5'),
          t('cc.dow.6'),
        ].map((d, i) => (
          <span
            key={d}
            className={`${styles.miniDow} ${i === 0 ? styles.sun : i === 6 ? styles.sat : ''}`}
          >
            {d}
          </span>
        ))}
        {monthGrid(ym).map((c, i) => {
          const status = statusOf(c.date);
          // 전체를 볼 때만 — 어느 지점이 마감했는지 점으로
          const others =
            target === null
              ? (data?.closures ?? []).filter((x) => x.date === c.date && x.orgUnitId !== null)
              : [];
          const leads = data?.counts.find((x) => x.date === c.date)?.leads ?? 0;
          const tip = [
            t('cc.dayTip', {
              v0: Number(c.date.slice(5, 7)),
              v1: Number(c.date.slice(8)),
              v2: c.date === todayKey ? t('cc.todaySuffix') : '',
              v3: status !== 'OPEN' ? ` · ${LABEL[status]}` : '',
            }),
            t('cc.movesN', { v0: leads }),
            ...others.map((x) => t('cc.closedOf', { v0: x.orgName ?? t('cc.all') })),
          ].join('\n');
          return (
            <button
              key={c.date}
              type="button"
              data-tip={tip}
              className={[
                styles.miniDay,
                i % 7 >= 5 && styles.tipLeft,
                !c.inMonth && styles.miniOut,
                status === 'CLOSED' && styles.miniClosed,
                c.dow === 0 && styles.sun,
                c.dow === 6 && styles.sat,
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={(e) => {
                if (!editable) return;
                e.stopPropagation();
                const box = e.currentTarget.closest('section')!.getBoundingClientRect();
                const r = e.currentTarget.getBoundingClientRect();
                setMenu({
                  date: c.date,
                  x: Math.min(r.left - box.left, box.width - 132),
                  y: r.bottom - box.top + 2,
                });
              }}
            >
              <span className={c.date === todayKey ? styles.miniTodayNum : undefined}>
                {Number(c.date.slice(8))}
              </span>
              {others.length > 0 && <i className={styles.miniDot} />}
            </button>
          );
        })}
      </div>
      {menu && (
        <div
          className={styles.miniMenu}
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.miniMenuHead}>
            {Number(menu.date.slice(5, 7))}
            {t('cc.dow.1')} {Number(menu.date.slice(8))}
            {t('cc.dow.0')}
            {target === null ? t('cc.allSep') : ''}
          </div>
          {(() => {
            const c = data?.closures.find(
              (x) => x.date === menu.date && (x.orgUnitId ?? null) === target,
            );
            return c?.byName || c?.at ? (
              <div className={styles.miniMenuWho}>
                {t('cc.closedBy', { v0: c.byName ?? '-', v1: c.at ? fmtDateTime(c.at) : '' })}
              </div>
            ) : null;
          })()}
          {(['CLOSED', 'OPEN'] as Status[]).map((s) => (
            <button
              key={s}
              type="button"
              role="menuitem"
              className={styles[`mm_${s}`]}
              onClick={() => void setStatus(menu.date, s)}
            >
              <i />
              {LABEL[s]}
              {statusOf(menu.date) === s && <Check size={13} />}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
