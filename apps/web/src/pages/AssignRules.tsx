import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Plus, UserRound, X } from 'lucide-react';
import { Button, Input, Switch, useToast } from '@sunghoon_lee/akron-ui';
import { Select } from '../components/ui/Select';
import {
  ASSIGN_DAYS,
  ASSIGN_RULE_DEFAULT,
  ASSIGN_SOURCES,
  assignAutoNow,
  assignPeriodAt,
  type AssignDayKey,
  type AssignPeriod,
  type AssignRuleData,
  type AssignSlot,
  type AssignSource,
  type AssignTargetRule,
  type TossTab,
} from '@tongin/shared';
import {
  DatePicker,
  PageCard,
  PageHeader,
  PageSkeleton,
  SegmentedControl,
  TimePicker,
} from '../components/ui';
import { AddressField } from '../components/ui/AddressField';
import { api, ApiError } from '../lib/api';
import styles from './assignRules.module.css';

interface Loaded {
  rule: AssignRuleData;
  counts: { hqPlanners: number; hqBranches: number; areaPlanners: number; areaBranches: number };
  updatedAt: string | null;
  updatedByName: string | null;
  /** 자동 시간이 아닐 때 접수를 먼저 받아 직접 넘기는 사람(토스 권한) */
  handlers: { name: string; position: string | null }[];
}
interface Candidate {
  source: AssignSource;
  kind: 'planner' | 'branch';
  id: string;
  name: string;
  rank: number | null;
  distanceKm: number | null;
  skip: 'LEAVE' | 'CLOSED' | 'REJECTED' | 'DUP' | null;
}
interface Plan {
  target: 'capital' | 'local' | null;
  day: AssignDayKey;
  auto: boolean;
  candidates: Candidate[];
  chosen: number | null;
}

type TargetKey = 'capital' | 'local';
const TARGETS: TargetKey[] = ['capital', 'local'];
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(11, 16);

/** 위·아래로 옮기기 */
function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** 순서를 바꾸는 목록 — 한 줄마다 위·아래(·빼기) */
function OrderList<K extends string>({
  items,
  label,
  hint,
  onChange,
  removable,
}: {
  items: K[];
  label: (k: K) => string;
  hint?: (k: K) => string | null;
  onChange: (next: K[]) => void;
  removable?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ol className={styles.order}>
      {items.map((k, i) => (
        <li key={k} className={styles.orderItem}>
          <span className={styles.orderNo}>{i + 1}</span>
          <span className={styles.orderText}>
            <b>{label(k)}</b>
            {hint?.(k) && <small>{hint(k)}</small>}
          </span>
          <span className={styles.orderBtns}>
            <button
              type="button"
              aria-label={t('arule.up')}
              disabled={i === 0}
              onClick={() => onChange(move(items, i, -1))}
            >
              <ChevronUp size={16} />
            </button>
            <button
              type="button"
              aria-label={t('arule.down')}
              disabled={i === items.length - 1}
              onClick={() => onChange(move(items, i, 1))}
            >
              <ChevronDown size={16} />
            </button>
            {removable && (
              <button
                type="button"
                aria-label={t('arule.remove')}
                onClick={() => onChange(items.filter((x) => x !== k))}
              >
                <X size={16} />
              </button>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * 배정 관리 — 본사로 들어온 새 접수의 자동 배정(출발지 수도권·지방마다 요일별 시간·우선순위),
 * 견적·작업 토스 창의 탭 순서, 반려 가능 시간, 작업 토스 조건을 정한다. 시험해 보기로 결과를 미리 본다.
 */
/** 한국 시간 날짜 'YYYY-MM-DD'(오늘에서 d일 뒤) */
function kstDate(d = 0) {
  return new Date(Date.now() + 9 * 3600_000 + d * 86400_000).toISOString().slice(0, 10);
}
/** 이번 주 금요일 18:00 ~ 월요일 00:00(옛 CS '주말기간 전국 시행'과 같은 모양) */
function weekendPeriod(): AssignPeriod {
  const dow = new Date(Date.now() + 9 * 3600_000).getUTCDay();
  const toFri = (5 - dow + 7) % 7;
  return {
    from: `${kstDate(toFri)}T18:00`,
    to: `${kstDate(toFri + 3)}T00:00`,
    mode: 'AUTO',
    target: 'all',
    memo: '',
  };
}

export default function AssignRules() {
  const { t } = useTranslation();
  const toast = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [rule, setRule] = useState<AssignRuleData>(ASSIGN_RULE_DEFAULT);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // 시험해 보기
  // 시험용 출발지 — 접수 화면과 같은 카카오 주소 검색(상세주소는 안 받는다)
  const [tFrom, setTFrom] = useState<Record<string, string>>({});
  const [tMove, setTMove] = useState('');
  const [tDate, setTDate] = useState(kstToday);
  const [tTime, setTTime] = useState(kstNow);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [testing, setTesting] = useState(false);

  const apply = (d: Loaded) => {
    setLoaded(d);
    setRule(d.rule);
  };
  useEffect(() => {
    api<Loaded>('/assign-rules')
      .then(apply)
      .catch((e) =>
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('arule.loadFailed') }),
      );
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [toast, t]);

  const dirty = useMemo(
    () => !!loaded && JSON.stringify(rule) !== JSON.stringify(loaded.rule),
    [rule, loaded],
  );

  if (!loaded) return <PageSkeleton />;

  const setTarget = (k: TargetKey, next: AssignTargetRule) => setRule((r) => ({ ...r, [k]: next }));
  const setSlots = (k: TargetKey, d: AssignDayKey, slots: AssignSlot[]) =>
    setTarget(k, { ...rule[k], auto: { ...rule[k].auto, [d]: slots } });

  const emptyOf = (s: AssignSource) => {
    const c = loaded.counts;
    const n =
      s === 'AREA_PLANNER'
        ? c.areaPlanners
        : s === 'HQ_PLANNER'
          ? c.hqPlanners
          : s === 'AREA_BRANCH'
            ? c.areaBranches
            : 1;
    return n === 0;
  };

  const save = async () => {
    setSaving(true);
    try {
      apply(await api<Loaded>('/assign-rules', { method: 'PUT', body: JSON.stringify(rule) }));
      toast({ type: 'success', title: t('arule.saved') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('arule.saveFailed') });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      setPlan(
        await api<Plan>('/assign-rules/preview', {
          method: 'POST',
          body: JSON.stringify({
            sido: tFrom.fromSido,
            sigungu: tFrom.fromSigungu || undefined,
            dong: tFrom.fromDong || undefined,
            addr: tFrom.fromAddr || undefined,
            lat: tFrom.fromLat ? Number(tFrom.fromLat) : undefined,
            lng: tFrom.fromLng ? Number(tFrom.fromLng) : undefined,
            moveDate: tMove || undefined,
            at: `${tDate}T${tTime || '00:00'}:00+09:00`,
            rule,
          }),
        }),
      );
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  };

  /** '김○○ 본부장, 박○○ 과장' — 사람이 넘기는 시간에 접수를 먼저 받는 분 */
  const handlers = loaded.handlers
    .map((h) => [h.name, h.position].filter(Boolean).join(' '))
    .join(', ');
  const handlerLine = handlers ? t('arule.handler', { v0: handlers }) : t('arule.handlerNone');

  const slotEditor = (k: TargetKey, d: AssignDayKey) => {
    const slots = rule[k].auto[d];
    const allDay = slots.length === 1 && slots[0].from === '00:00' && slots[0].to === '24:00';
    return (
      <div key={d} className={styles.day}>
        <b className={styles.dayName}>{t(`arule.day.${d}`)}</b>
        <div className={styles.slots}>
          {!slots.length && (
            <span className={styles.manual}>
              {t('arule.manualAllDay')}
              {handlers && <b>→ {handlers}</b>}
            </span>
          )}
          {allDay ? (
            <span className={styles.slot}>
              <span className={styles.allDay}>{t('arule.allDay')}</span>
              <button
                type="button"
                aria-label={t('arule.remove')}
                onClick={() => setSlots(k, d, [])}
              >
                <X size={14} />
              </button>
            </span>
          ) : (
            slots.map((s, i) => (
              <span key={i} className={styles.slot}>
                <span className={styles.time}>
                  <TimePicker
                    size="sm"
                    minuteStep={10}
                    value={s.from}
                    onChange={(v) =>
                      v &&
                      setSlots(
                        k,
                        d,
                        slots.map((x, j) => (j === i ? { ...x, from: v } : x)),
                      )
                    }
                  />
                </span>
                <span>~</span>
                <span className={styles.time}>
                  <TimePicker
                    size="sm"
                    minuteStep={10}
                    clearable
                    placeholder="24:00"
                    value={s.to === '24:00' ? '' : s.to}
                    onChange={(v) =>
                      setSlots(
                        k,
                        d,
                        slots.map((x, j) => (j === i ? { ...x, to: v || '24:00' } : x)),
                      )
                    }
                  />
                </span>
                <button
                  type="button"
                  aria-label={t('arule.remove')}
                  onClick={() =>
                    setSlots(
                      k,
                      d,
                      slots.filter((_, j) => j !== i),
                    )
                  }
                >
                  <X size={14} />
                </button>
              </span>
            ))
          )}
          <span className={styles.slotBtns}>
            <Button
              size="sm"
              variant="ghost"
              disabled={slots.length >= 6 || allDay}
              onClick={() => setSlots(k, d, [...slots, { from: '18:00', to: '24:00' }])}
            >
              <Plus size={14} /> {t('arule.addSlot')}
            </Button>
            {!allDay && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSlots(k, d, [{ from: '00:00', to: '24:00' }])}
              >
                {t('arule.allDay')}
              </Button>
            )}
          </span>
        </div>
      </div>
    );
  };

  const targetCard = (k: TargetKey) => {
    const r = rule[k];
    const auto = assignAutoNow(rule, k, now);
    const period = assignPeriodAt(rule.periods, k, now);
    const rest = ASSIGN_SOURCES.filter((s) => !r.order.includes(s));
    return (
      <PageCard
        key={k}
        title={t(`arule.target.${k}`)}
        actions={
          <span className={auto ? styles.nowAuto : styles.nowManual}>
            {t('arule.now')} · {auto ? t('arule.nowAuto') : t('arule.nowManual')}
            {period && ` · ${t('arule.byPeriod')}`}
          </span>
        }
      >
        <p className={styles.hint}>{t(`arule.targetHint.${k}`)}</p>
        <h4 className={styles.sub}>{t('arule.autoTitle')}</h4>
        <p className={styles.hint}>{t('arule.autoHint')}</p>
        <p className={handlers ? styles.handler : styles.warn}>
          <UserRound size={15} /> {handlerLine}
        </p>
        <div className={styles.days}>{ASSIGN_DAYS.map((d) => slotEditor(k, d))}</div>

        <h4 className={styles.sub}>{t('arule.orderTitle')}</h4>
        <p className={styles.hint}>{t('arule.orderHint')}</p>
        {r.order.length ? (
          <OrderList
            items={r.order}
            removable
            label={(s) => t(`arule.src.${s}`)}
            hint={(s) =>
              emptyOf(s)
                ? `${t(`arule.srcHint.${s}`)} · ⚠ ${t('arule.emptyRank')}`
                : t(`arule.srcHint.${s}`)
            }
            onChange={(order) => setTarget(k, { ...r, order })}
          />
        ) : (
          <p className={styles.warn}>{t('arule.orderEmpty')}</p>
        )}
        {rest.length > 0 && (
          <div className={styles.addSource}>
            <Select
              size="sm"
              value=""
              placeholder={t('arule.addSource')}
              onValueChange={(v) =>
                v && setTarget(k, { ...r, order: [...r.order, v as AssignSource] })
              }
              options={rest.map((s) => ({ value: s, label: t(`arule.src.${s}`) }))}
            />
          </div>
        )}
      </PageCard>
    );
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('arule.title')}
        subtitle={t('arule.subtitle')}
        actions={
          <>
            {loaded.updatedAt && (
              <span className={styles.updated}>
                {t('arule.lastSaved', {
                  v0: loaded.updatedByName ?? '-',
                  v1: new Date(loaded.updatedAt).toLocaleString(),
                })}
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={() => setRule(ASSIGN_RULE_DEFAULT)}>
              {t('arule.reset')}
            </Button>
            <Button variant="primary" size="sm" disabled={!dirty} loading={saving} onClick={save}>
              {t('common.save')}
            </Button>
          </>
        }
      />

      <div className={styles.split}>
        <div className={styles.main}>
          <PageCard title={t('arule.periodTitle')}>
            <div className={styles.stack}>
              <p className={styles.hint}>{t('arule.periodHint')}</p>
              {rule.periods.length === 0 && <p className={styles.hint}>{t('arule.periodEmpty')}</p>}
              {rule.periods.map((p, i) => {
                const set = (patch: Partial<AssignPeriod>) =>
                  setRule((r) => ({
                    ...r,
                    periods: r.periods.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                  }));
                const past = p.to <= new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16);
                return (
                  <div key={i} className={`${styles.periodRow} ${past ? styles.periodPast : ''}`}>
                    <DatePicker
                      value={p.from.slice(0, 10)}
                      onChange={(v) => v && set({ from: `${v}T${p.from.slice(11)}` })}
                    />
                    <TimePicker
                      size="sm"
                      value={p.from.slice(11)}
                      onChange={(v) => v && set({ from: `${p.from.slice(0, 10)}T${v}` })}
                    />
                    <span>~</span>
                    <DatePicker
                      value={p.to.slice(0, 10)}
                      onChange={(v) => v && set({ to: `${v}T${p.to.slice(11)}` })}
                    />
                    <TimePicker
                      size="sm"
                      value={p.to.slice(11)}
                      onChange={(v) => v && set({ to: `${p.to.slice(0, 10)}T${v}` })}
                    />
                    <Select
                      value={p.target}
                      onValueChange={(v) => set({ target: v as AssignPeriod['target'] })}
                      options={(['all', 'capital', 'local'] as const).map((x) => ({
                        value: x,
                        label: t(`arule.periodTarget.${x}`),
                      }))}
                    />
                    <SegmentedControl
                      value={p.mode}
                      onChange={(v) => set({ mode: v as AssignPeriod['mode'] })}
                      options={[
                        { value: 'AUTO', label: t('arule.periodAuto') },
                        { value: 'MANUAL', label: t('arule.periodManual') },
                      ]}
                    />
                    <Input
                      value={p.memo ?? ''}
                      placeholder={t('arule.periodMemo')}
                      className={styles.periodMemo}
                      onChange={(e) => set({ memo: e.target.value })}
                    />
                    {past && <span className={styles.hint}>{t('arule.periodEnded')}</span>}
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={t('arule.remove')}
                      onClick={() =>
                        setRule((r) => ({ ...r, periods: r.periods.filter((_, j) => j !== i) }))
                      }
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })}
              <span className={styles.inline}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={rule.periods.length >= 100}
                  onClick={() =>
                    setRule((r) => ({
                      ...r,
                      periods: [
                        ...r.periods,
                        {
                          from: `${kstDate()}T18:00`,
                          to: `${kstDate(1)}T00:00`,
                          mode: 'AUTO',
                          target: 'all',
                          memo: '',
                        },
                      ],
                    }))
                  }
                >
                  <Plus size={14} /> {t('arule.periodAdd')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={rule.periods.length >= 100}
                  onClick={() =>
                    setRule((r) => ({
                      ...r,
                      periods: [...r.periods, { ...weekendPeriod(), memo: t('arule.weekendMemo') }],
                    }))
                  }
                >
                  <Plus size={14} /> {t('arule.periodWeekend')}
                </Button>
              </span>
            </div>
          </PageCard>

          {TARGETS.map(targetCard)}

          <PageCard title={t('arule.commonTitle')}>
            <div className={styles.stack}>
              <Switch
                size="sm"
                checked={rule.skipLeave}
                onCheckedChange={(v: boolean) => setRule((r) => ({ ...r, skipLeave: v }))}
                label={t('arule.skipLeave')}
              />
              <p className={styles.hint}>{t('arule.fixedRules')}</p>
            </div>
          </PageCard>

          <PageCard title={t('arule.consultTitle')}>
            <div className={styles.stack}>
              <p className={styles.hint}>{t('arule.consultHint')}</p>
              <OrderList<TossTab>
                items={rule.consultTabs}
                label={(k) => t(`arule.tab.${k}`)}
                onChange={(consultTabs) => setRule((r) => ({ ...r, consultTabs }))}
              />
              <Switch
                size="sm"
                checked={rule.rejectHours != null}
                onCheckedChange={(v: boolean) =>
                  setRule((r) => ({ ...r, rejectHours: v ? 24 : null }))
                }
                label={t('arule.rejectLimit')}
              />
              {rule.rejectHours != null && (
                <span className={styles.inline}>
                  {t('arule.rejectHours')}
                  <Input
                    type="number"
                    min={1}
                    max={720}
                    value={String(rule.rejectHours)}
                    className={styles.num}
                    onChange={(e) =>
                      setRule((r) => ({
                        ...r,
                        rejectHours: Math.max(
                          1,
                          Math.min(720, Math.round(Number(e.target.value) || 1)),
                        ),
                      }))
                    }
                  />
                  {t('arule.rejectHoursUnit')}
                </span>
              )}
            </div>
          </PageCard>

          <PageCard title={t('arule.estimateTitle')}>
            <div className={styles.stack}>
              <p className={styles.hint}>{t('arule.estimateHint')}</p>
              <OrderList<Exclude<TossTab, 'planner'>>
                items={rule.estimateTabs}
                label={(k) => t(`arule.tab.${k}`)}
                onChange={(estimateTabs) => setRule((r) => ({ ...r, estimateTabs }))}
              />
              <Switch
                size="sm"
                checked={rule.estimateNeedsDeposit}
                onCheckedChange={(v: boolean) =>
                  setRule((r) => ({ ...r, estimateNeedsDeposit: v }))
                }
                label={t('arule.needDeposit')}
              />
            </div>
          </PageCard>
        </div>
        <aside className={styles.side}>
          <PageCard title={t('arule.testTitle')}>
            <p className={styles.hint}>{t('arule.testHint')}</p>
            <div className={styles.testRow}>
              <AddressField
                addrPrefix="from"
                label={t('arule.from')}
                values={tFrom}
                setField={(name, value) => {
                  setTFrom((f) => ({ ...f, [name]: value }));
                  setPlan(null);
                }}
                noDetail
              />
              <label className={styles.field}>
                <span>{t('arule.moveDate')}</span>
                <DatePicker value={tMove} onChange={setTMove} />
              </label>
              <label className={styles.field}>
                <span>{t('arule.at')}</span>
                <span className={styles.atRow}>
                  <DatePicker value={tDate} onChange={(v) => v && setTDate(v)} />
                  <span className={styles.time}>
                    <TimePicker size="sm" value={tTime} onChange={(v) => v && setTTime(v)} />
                  </span>
                </span>
              </label>
              <Button
                size="sm"
                variant="primary"
                loading={testing}
                disabled={!tFrom.fromSido}
                onClick={test}
              >
                {t('arule.run')}
              </Button>
            </div>
            {plan && (
              <div className={styles.result}>
                {!plan.target ? (
                  <p className={styles.warn}>{t('arule.noOrigin')}</p>
                ) : (
                  <>
                    <p className={styles.resultHead}>
                      <b>{t(`arule.target.${plan.target}`)}</b> · {t(`arule.day.${plan.day}`)}
                    </p>
                    {plan.auto ? (
                      <p className={styles.resultMain}>
                        {plan.chosen == null
                          ? t('arule.resNone')
                          : t('arule.resChosen', { v0: plan.candidates[plan.chosen].name })}
                      </p>
                    ) : (
                      <>
                        <p className={styles.resultMain}>
                          {handlers
                            ? t('arule.resHandler', { v0: handlers })
                            : t('arule.handlerNone')}
                        </p>
                        <p className={styles.hint}>{t('arule.resManual')}</p>
                        {plan.candidates.length > 0 && (
                          <p className={styles.candsTitle}>{t('arule.candsManual')}</p>
                        )}
                      </>
                    )}
                    <ol className={styles.cands}>
                      {plan.candidates.map((c, i) => (
                        <li
                          key={`${c.source}:${c.id}`}
                          className={
                            plan.auto && i === plan.chosen
                              ? styles.candPicked
                              : c.skip
                                ? styles.candSkip
                                : undefined
                          }
                        >
                          <span className={styles.candSrc}>{t(`arule.src.${c.source}`)}</span>
                          <b>{c.name}</b>
                          {c.rank != null && (
                            <span className={styles.muted}>{t('arule.rank', { v0: c.rank })}</span>
                          )}
                          {c.distanceKm != null && (
                            <span className={styles.muted}>
                              {t('arule.km', { v0: c.distanceKm })}
                            </span>
                          )}
                          {plan.auto && i === plan.chosen ? (
                            <span className={styles.pickTag}>{t('arule.picked')}</span>
                          ) : (
                            c.skip && (
                              <span className={styles.skipTag}>{t(`arule.skip.${c.skip}`)}</span>
                            )
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </div>
            )}
          </PageCard>
        </aside>
      </div>
    </div>
  );
}
