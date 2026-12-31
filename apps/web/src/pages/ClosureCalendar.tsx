import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, Unlock } from 'lucide-react';
import { isBranchAccount } from '@tongin/shared';
import { api, ApiError } from '../lib/api';
import { fmtDateTime } from '../lib/dateFormat';
import { isSonEomneunNal } from '../lib/sonEomneunNal';
import { ClosureTable } from '../components/closure/ClosureTable';
import { BranchPick } from '../components/closure/BranchPick';
import {
  monthGrid,
  shiftMonth,
  thisMonth,
  today,
  useClosureRights,
  useClosures,
  type ClosureLog,
} from '../components/closure/useClosures';
import {
  Button,
  ListPage,
  Modal,
  SegmentedControl,
  usePageLoading,
  useToast,
} from '../components/ui';
import { useMenuLabel } from '../lib/menu';
import { useAuth } from '../auth/AuthContext';
import styles from './ClosureCalendar.module.css';

/**
 * 마감 캘린더 — 전 가맹점(줄은 지점, 칸은 날짜인 현황표, 처음 여는 화면)과
 * 가맹점별(한 화면에 지점 하나, 머리의 지점 이름을 눌러 바꾼다) 두 가지로 본다.
 * 날마다 마감 여부·이사 건수·손 없는 날. 날짜를 누르면 마감/여유를 바꾸고 바꾼 기록을 본다.
 * 마감 걸기·풀기는 본사만(누가 했는지 기록에 남는다). 가맹점 계정은 자기 지점 달력만 본다.
 */
export default function ClosureCalendar() {
  const { t } = useTranslation();
  const toast = useToast();
  const menuLabel = useMenuLabel();
  const [params, setParams] = useSearchParams();
  const { hq, ownOrgId, branches, canEdit } = useClosureRights();
  const branch = isBranchAccount(useAuth().user);
  const [ym, setYm] = useState(thisMonth);
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<ClosureLog[]>([]);

  // 볼 지점 — 주소의 ?org=, 없으면 본사 직영점(이름에 '직영') · 지점 직원은 자기 지점 · 첫 지점
  const direct = branches.find((b) => b.name.includes('직영'))?.id;
  const own = branches.find((b) => b.id === ownOrgId)?.id;
  const org = branch
    ? (ownOrgId ?? null)
    : (params.get('org') ?? (hq ? (direct ?? own) : (own ?? direct)) ?? branches[0]?.id ?? null);
  // 처음엔 전 가맹점 현황표 — 지점을 골라 들어온 주소(?org=)는 그 지점 달력
  const view =
    !branch && (params.get('view') ?? (params.get('org') ? 'one' : 'all')) === 'all'
      ? 'all'
      : 'one';
  /** 날짜 창에서 다루는 지점 — 전 지점 표에서는 누른 칸의 지점 */
  const [cellOrg, setCellOrg] = useState<string | null>(null);
  const target = view === 'all' ? cellOrg : org;
  const targetName = branches.find((b) => b.id === target)?.name ?? '';
  const { data, reload } = useClosures(ym, org);
  usePageLoading(!data);
  const editable = canEdit(target);
  const todayKey = today();
  const [y, m] = ym.split('-').map(Number);

  /** 이 지점이 그날 마감인가(전체 마감도 마감) */
  const closureOf = (date: string, id: string | null = org) =>
    data?.closures.find((c) => c.date === date && (c.orgUnitId === id || c.orgUnitId === null));

  const loadLogs = async (date: string) => {
    if (!target) return;
    try {
      setLogs(await api<ClosureLog[]>(`/move-closures/logs?date=${date}&orgUnitId=${target}`));
    } catch {
      setLogs([]);
    }
  };
  useEffect(() => {
    if (day) void loadLogs(day);
  }, [day, target]);

  const setStatus = async (status: 'CLOSED' | 'OPEN') => {
    if (!day || !target) return;
    setBusy(true);
    try {
      await api('/move-closures/status', {
        method: 'POST',
        body: JSON.stringify({ date: day, orgUnitId: target, status }),
      });
      await reload();
      await loadLogs(day);
      toast({
        type: 'success',
        title: status === 'CLOSED' ? t('clo.closedDone') : t('clo.openDone'),
      });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('cc.changeFailed') });
    } finally {
      setBusy(false);
    }
  };

  const cells = useMemo(() => monthGrid(ym), [ym]);
  const closedN = cells.filter((c) => c.inMonth && closureOf(c.date)).length;
  const dayClosure = day ? closureOf(day, target) : undefined;

  return (
    <ListPage
      fit
      title={menuLabel('closures')}
      subtitle={t(branch ? 'clo.subBranch' : view === 'all' ? 'clo.subAll' : 'clo.sub')}
    >
      <div className={styles.bar}>
        <b className={styles.month}>{t('cc.yearMonth', { v0: y, v1: m })}</b>
        {view === 'one' && !branch && (
          <BranchPick
            size="lg"
            value={org}
            branches={branches}
            ownOrgId={ownOrgId}
            onChange={(id) => setParams({ org: id })}
          />
        )}
        <span className={styles.nav}>
          <button
            type="button"
            aria-label={t('cc.prevMonth')}
            onClick={() => setYm(shiftMonth(ym, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={t('cc.nextMonth')}
            onClick={() => setYm(shiftMonth(ym, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </span>
        <Button size="sm" variant="outline" onClick={() => setYm(thisMonth())}>
          {t('picker.today')}
        </Button>
        {!branch && (
          <SegmentedControl
            value={view}
            onChange={(v) =>
              setParams({
                ...(params.get('org') && { org: params.get('org')! }),
                view: v,
              })
            }
            options={[
              { value: 'all', label: t('clo.viewAll') },
              { value: 'one', label: t('clo.viewOne') },
            ]}
          />
        )}
        <span className={styles.keys}>
          <span>
            <i className={styles.keyClosed} /> {t('cc.cal.CLOSED')}
          </span>
          <span>
            <i className={styles.keySon} /> {t('picker.son')}
          </span>
          {view === 'one' && <b>{t('clo.closedN', { v0: closedN })}</b>}
        </span>
      </div>
      {view === 'all' ? (
        <ClosureTable
          ym={ym}
          branches={branches}
          closures={data?.closures ?? []}
          onPick={(id, date) => {
            setCellOrg(id);
            setDay(date);
          }}
          onBranch={(id) => setParams({ org: id })}
        />
      ) : (
        <div className={styles.grid}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={i}
              className={`${styles.dow} ${i === 0 ? styles.sun : i === 6 ? styles.sat : ''}`}
            >
              {t(`cc.dow.${i}` as 'cc.dow.0')}
            </span>
          ))}
          {cells.map((c) => {
            const cl = closureOf(c.date);
            const leads = data?.counts.find((x) => x.date === c.date)?.leads ?? 0;
            const [yy, mm, dd] = c.date.split('-').map(Number);
            const son = isSonEomneunNal(new Date(yy, mm - 1, dd));
            return (
              <button
                key={c.date}
                type="button"
                className={[
                  styles.cell,
                  !c.inMonth && styles.out,
                  cl && styles.closed,
                  c.date === day && styles.sel,
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setDay(c.date)}
              >
                <span className={styles.top}>
                  <span
                    className={[
                      styles.num,
                      c.dow === 0 && styles.sun,
                      c.dow === 6 && styles.sat,
                      c.date === todayKey && styles.today,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {dd}
                  </span>
                  {son && <i className={styles.son} title={t('picker.son')} />}
                </span>
                {cl && (
                  <span className={styles.closedTag}>
                    <Lock size={11} />{' '}
                    {cl.orgUnitId === null ? t('clo.allClosed') : t('cc.cal.CLOSED')}
                  </span>
                )}
                {cl?.byName && <span className={styles.who}>{cl.byName}</span>}
                {leads > 0 && <span className={styles.leads}>{t('cc.movesN', { v0: leads })}</span>}
              </button>
            );
          })}
        </div>
      )}

      <Modal
        open={!!day}
        onOpenChange={(o) => !o && setDay(null)}
        size="sm"
        title={
          day
            ? t('clo.dayTitle', {
                v0: Number(day.slice(5, 7)),
                v1: Number(day.slice(8)),
                v2: targetName,
              })
            : ''
        }
      >
        {day && (
          <div className={styles.dayBody}>
            <div className={styles.state}>
              {dayClosure ? (
                <>
                  <span className={styles.closedTag}>
                    <Lock size={12} /> {t('cc.cal.CLOSED')}
                  </span>
                  {dayClosure.byName && (
                    <small>
                      {t('cc.closedBy', {
                        v0: dayClosure.byName,
                        v1: dayClosure.at ? fmtDateTime(dayClosure.at) : '',
                      })}
                    </small>
                  )}
                </>
              ) : (
                <span className={styles.openTag}>{t('cc.cal.OPEN')}</span>
              )}
            </div>
            {editable &&
              (dayClosure ? (
                dayClosure.orgUnitId === null ? (
                  <p className={styles.muted}>{t('clo.allClosedHint')}</p>
                ) : (
                  <Button variant="outline" disabled={busy} onClick={() => void setStatus('OPEN')}>
                    <Unlock size={14} /> {t('clo.doOpen')}
                  </Button>
                )
              ) : (
                <Button variant="primary" disabled={busy} onClick={() => void setStatus('CLOSED')}>
                  <Lock size={14} /> {t('clo.doClose')}
                </Button>
              ))}
            {!editable && (
              <p className={styles.muted}>{t(branch ? 'clo.readOnlyBranch' : 'clo.readOnly')}</p>
            )}
            <h4>{t('misc2.closureLog')}</h4>
            {logs.length ? (
              <ul className={styles.log}>
                {logs.map((l) => (
                  <li key={l.id}>
                    <span className={styles.logAt}>{fmtDateTime(l.at)}</span>
                    <b>{l.byName ?? '-'}</b>
                    <span className={l.action === 'CLOSED' ? styles.closedTag : styles.openTag}>
                      {l.action === 'CLOSED' ? t('cc.cal.CLOSED') : t('cc.cal.OPEN')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>{t('misc2.noClosureLog')}</p>
            )}
          </div>
        )}
      </Modal>
    </ListPage>
  );
}
