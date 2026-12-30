import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isSonEomneunNal } from '../../lib/sonEomneunNal';
import { Checkbox, SearchInput } from '../ui';
import { monthGrid, today, type Closure } from './useClosures';
import styles from './closureTable.module.css';

/** 띄어쓰기·대소문자 없이 견준다 */
const plain = (v: string) => v.replace(/\s/g, '').toLowerCase();

/**
 * 전 지점 마감 현황 — 줄은 지점, 칸은 그 달의 날짜. 칸을 누르면 그 지점·날짜의 마감 창을 연다.
 * 전체 마감(지점 없는 마감)은 모든 지점이 마감인 것으로 보인다.
 */
export function ClosureTable({
  ym,
  branches,
  closures,
  onPick,
  onBranch,
}: {
  ym: string;
  branches: { id: string; name: string }[];
  closures: Closure[];
  onPick: (orgUnitId: string, date: string) => void;
  /** 지점 이름을 누르면 — 그 지점 달력으로 */
  onBranch: (orgUnitId: string) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [onlyClosed, setOnlyClosed] = useState(false);
  const todayKey = today();
  const days = useMemo(
    () =>
      monthGrid(ym)
        .filter((c) => c.inMonth)
        .map((c) => {
          const [y, m, d] = c.date.split('-').map(Number);
          return { ...c, d, son: isSonEomneunNal(new Date(y, m - 1, d)) };
        }),
    [ym],
  );
  const { rows, all } = useMemo(() => {
    const inMonth = closures.filter((c) => c.date.startsWith(ym));
    const all = new Set(inMonth.filter((c) => c.orgUnitId === null).map((c) => c.date));
    const by = new Map<string, Set<string>>();
    for (const c of inMonth)
      if (c.orgUnitId) by.set(c.orgUnitId, (by.get(c.orgUnitId) ?? new Set()).add(c.date));
    return {
      all,
      rows: [...branches]
        .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }))
        .map((b) => {
          const closed = new Set([...(by.get(b.id) ?? []), ...all]);
          return { ...b, closed };
        }),
    };
  }, [branches, closures, ym]);
  const shown = rows.filter(
    (r) => plain(r.name).includes(plain(q)) && (!onlyClosed || r.closed.size > 0),
  );
  const dayCls = (c: (typeof days)[number]) =>
    [
      c.dow === 0 && styles.sun,
      c.dow === 6 && styles.sat,
      c.date === todayKey && styles.today,
      all.has(c.date) && styles.allDay,
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <>
      <div className={styles.tools}>
        <SearchInput value={q} onChange={setQ} placeholder={t('toss.find')} width={260} />
        <Checkbox
          checked={onlyClosed}
          onCheckedChange={(v) => setOnlyClosed(v === true)}
          label={t('clo.onlyClosed')}
        />
        <span className={styles.count}>{t('clo.branchN', { v0: shown.length })}</span>
      </div>
      <div className={styles.wrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.name}>{t('clo.branch')}</th>
              {days.map((c) => (
                <th key={c.date} className={dayCls(c)}>
                  <span>{c.d}</span>
                  <small>{t(`cc.dow.${c.dow}` as 'cc.dow.0')}</small>
                  {c.son && <i className={styles.son} title={t('picker.son')} />}
                </th>
              ))}
              <th className={styles.sum}>{t('clo.sum')}</th>
            </tr>
            <tr className={styles.total}>
              <th className={styles.name}>{t('clo.closedBranches')}</th>
              {days.map((c) => {
                const n = shown.filter((r) => r.closed.has(c.date)).length;
                return <th key={c.date}>{n || '-'}</th>;
              })}
              <th className={styles.sum}>{shown.reduce((s, r) => s + r.closed.size, 0)}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <th className={styles.name} scope="row">
                  <button type="button" title={t('clo.openBranch')} onClick={() => onBranch(r.id)}>
                    {r.name}
                  </button>
                </th>
                {days.map((c) => {
                  const on = r.closed.has(c.date);
                  return (
                    <td key={c.date} className={on ? styles.closed : undefined}>
                      <button
                        type="button"
                        aria-label={`${r.name} ${c.d} ${t(on ? 'cc.cal.CLOSED' : 'cc.cal.OPEN')}`}
                        onClick={() => onPick(r.id, c.date)}
                      >
                        {on ? t('cc.cal.CLOSED') : '-'}
                      </button>
                    </td>
                  );
                })}
                <td className={styles.sum}>{r.closed.size || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className={styles.empty}>{t('ui.noMatch')}</p>}
      </div>
    </>
  );
}
