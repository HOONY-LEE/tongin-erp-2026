import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, ApiError } from '../../lib/api';
import { Button, Modal, SearchInput, SegmentedControl, Spinner, useToast } from '../ui';
import { EmployeeChip, type EmployeeBrief } from '../ui/EmployeeChip';
import { TossRankEditor, type RankKind } from './TossRankEditor';
import styles from './BranchTossModal.module.css';

interface Suggestion {
  orgUnitId: string;
  name: string;
  addr: string | null;
  distanceKm: number | null;
  closed: boolean;
  territory: boolean;
  rejected: boolean;
  rank: number | null;
  /** 출발지 지역 순위표에서의 순위 */
  areaRank: number | null;
  lat: number | null;
  lng: number | null;
}
interface Planner {
  employeeId: string;
  name: string;
  position: string | null;
  /** 프로필 칩에 쓰는 직원 요약 */
  employee: EmployeeBrief;
  /** 담당 지역 — 지역별 순위표에 들어 있는 시·군·구(많이 맡은 순) */
  areas: string[];
  /** 전체 순위표 순위(지역 순위표에만 있으면 null) */
  rank: number | null;
  /** 출발지 지역 순위표에서의 순위 */
  areaRank: number | null;
}
interface Suggestions {
  /** 탭 순서(배정 관리) */
  tabs?: { consult: Tab[]; estimate: Tab[] };
  /** 전속 — 견적은 본사 플래너에게만 */
  hqEstimateOnly?: boolean;
  moveDate: string | null;
  hasOrigin: boolean;
  from: { lat: number; lng: number } | null;
  allClosed: boolean;
  /** 출발지에 맞은 지역 순위표 — 동 기준 / 구 전체 / 동을 몰라 합친 것 */
  area: {
    sido: string;
    sigungu: string;
    dong: string | null;
    level: 'dong' | 'gu' | 'mixed';
  } | null;
  branches: Suggestion[];
  plannerEmpId: string | null;
  planners: Planner[];
}
type Tab = 'near' | 'rank' | 'planner';
/** 본사 직영점 — 이름에 '직영'(마감 캘린더와 같은 기준) */
const isDirect = (b: { name: string }) => b.name.includes('직영');

/** 추천 표시를 붙일 개수(마감 아닌 가까운 지점) */
const PICKS = 3;

const COLOR = {
  from: '#dc2626',
  picked: '#f97316',
  pick: '#16a34a',
  closed: '#a1a1aa',
  normal: '#2563eb',
};

/**
 * 견적 토스하기 / 작업 토스하기 — 본사 접수(새 접수·반려 건)를 사람이 골라 본사 플래너나 가맹점에 넘긴다.
 * 탭(상담): 본사 플래너 → 가맹점 순위 → 가까운 순. 작업 토스는 플래너 탭 없이 가맹점 순위부터. 지점 탭은 오른쪽 지도에 출발지와 지점을 찍는다.
 * 이사 날짜에 마감한 지점은 고를 수 없다.
 */
export function BranchTossModal({
  leadId,
  open,
  onClose,
  onDone,
  mode = 'consult',
}: {
  leadId: string;
  /** consult: 견적 토스(본사 플래너 배정 포함), estimate: 작업 토스(계약금 들어온 건을 가맹점에) */
  mode?: 'consult' | 'estimate';
  open: boolean;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState<Suggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 견적 토스: 본사 플래너 → 가맹점 순위 → 가까운 순 / 작업 토스: 가맹점 순위 → 가까운 순
  const [tab, setTab] = useState<Tab>(mode === 'consult' ? 'planner' : 'rank');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [planner, setPlanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editKind, setEditKind] = useState<RankKind | null>(null);

  const load = useCallback(() => {
    setData(null);
    setError(null);
    api<Suggestions>(`/leads/${leadId}/branch-suggestions`)
      .then(setData)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [leadId]);

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setPlanner(null);
    setQ('');
    load();
  }, [open, load]);
  // 탭 순서는 배정 관리에서 정한다 — 불러오면 첫 탭을 연다
  const tabOrder: Tab[] =
    (mode === 'consult' ? data?.tabs?.consult : data?.tabs?.estimate) ??
    (mode === 'consult' ? ['planner', 'rank', 'near'] : ['rank', 'near']);
  const firstTab = tabOrder[0];
  // 창을 열고 처음 불러왔을 때만 첫 탭으로(순위 고친 뒤 다시 불러올 땐 그대로)
  const tabSet = useRef(false);
  useEffect(() => {
    if (!open) tabSet.current = false;
    else if (data && !tabSet.current) {
      tabSet.current = true;
      setTab(firstTab);
    }
  }, [open, data, firstTab]);

  const recommended = useMemo(
    () =>
      new Set(
        (data?.branches ?? [])
          .filter((b) => !b.closed && !b.rejected)
          .slice(0, PICKS)
          .map((b) => b.orgUnitId),
      ),
    [data],
  );
  const ordered = useMemo(() => {
    const list = data?.branches ?? [];
    if (tab !== 'rank') return list;
    // 그 지역 순위표의 가맹점이 먼저(지역 순위대로), 그 뒤에 전체 순위표
    const ranked = list
      .filter((b) => b.areaRank != null || b.rank != null)
      .sort(
        (a, b) => (a.areaRank ?? 1e9) - (b.areaRank ?? 1e9) || (a.rank ?? 1e9) - (b.rank ?? 1e9),
      );
    if (mode !== 'estimate') return ranked;
    // 작업 토스는 1순위 본사 직영팀(순위표에 없어도 맨 위), 그다음 가맹점 순위 — 본부장 답(2026-12-18)
    const direct = list.filter(isDirect);
    return [...direct, ...ranked.filter((b) => !isDirect(b))];
  }, [data, tab, mode]);
  const term = q.trim();
  // 지점은 이름으로만 찾는다(띄어쓰기·대소문자 무시). 순위 탭에서도 순위표에 없는 지점까지 뒤에 이어 찾는다
  const plain = (v: string) => v.replace(/\s/g, '').toLowerCase();
  const nameHit = (b: Suggestion) => plain(b.name).includes(plain(term));
  const shown = term
    ? [...ordered, ...(data?.branches ?? []).filter((b) => !ordered.includes(b))].filter(nameHit)
    : ordered;
  const plannersShown = (data?.planners ?? []).filter(
    (p) => !term || p.name.includes(term) || p.areas.some((a) => a.includes(term)),
  );
  const target = data?.branches.find((b) => b.orgUnitId === picked);
  const targetPlanner = data?.planners.find((p) => p.employeeId === planner);
  const isPlanner = tab === 'planner';

  const submit = async () => {
    setBusy(true);
    try {
      if (isPlanner) {
        if (!planner) return;
        await api(`/leads/${leadId}/assign-planner`, {
          method: 'POST',
          body: JSON.stringify({ employeeId: planner }),
        });
        toast({ type: 'success', title: t('toss.assignedTo', { v0: targetPlanner?.name ?? '' }) });
      } else {
        if (!picked) return;
        await api(`/leads/${leadId}/${mode === 'estimate' ? 'estimate-toss' : 'toss'}`, {
          method: 'POST',
          body: JSON.stringify({ orgUnitId: picked }),
        });
        toast({ type: 'success', title: t('toss.done', { v0: target?.name ?? '' }) });
      }
      onClose();
      await onDone();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('toss.failed') });
    } finally {
      setBusy(false);
    }
  };

  const areaName = data?.area ? [data.area.sigungu, data.area.dong].filter(Boolean).join(' ') : '';
  const areaHint = !data?.area
    ? ''
    : data.area.level === 'mixed'
      ? t('toss.areaMixed', { v0: areaName })
      : t('toss.areaOf', { v0: areaName });
  const hint = isPlanner
    ? `${areaHint} ${t('toss.hintPlanner')}`.trim()
    : tab === 'rank'
      ? `${areaHint} ${t('toss.hintRank')}`.trim()
      : data?.moveDate
        ? t('toss.hintDate', { v0: data.moveDate })
        : t('toss.hintNoDate');

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={mode === 'estimate' ? t('toss.estimateTitle') : t('toss.title')}
      size="lg"
    >
      <div className={styles.body}>
        <div className={styles.bar}>
          <SegmentedControl
            value={tab}
            onChange={(v) => setTab(v as Tab)}
            options={[
              ...tabOrder.map((v) => ({
                value: v,
                label:
                  v === 'planner'
                    ? t('toss.tabPlanner')
                    : v === 'rank'
                      ? t('toss.tabRank')
                      : t('toss.tabNear'),
              })),
            ]}
          />
          {tab !== 'near' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditKind(isPlanner ? 'PLANNER' : 'BRANCH')}
            >
              {t('toss.editRank')}
            </Button>
          )}
        </div>
        <p className={styles.hint}>
          {hint}
          {!isPlanner && data && !data.hasOrigin && ` ${t('toss.noOrigin')}`}
        </p>
        {mode === 'consult' && data?.hqEstimateOnly && (
          <p className={styles.warn}>{t('toss.exclusiveHq')}</p>
        )}
        {!isPlanner && data?.allClosed && <p className={styles.warn}>{t('toss.allClosed')}</p>}
        <div className={isPlanner ? styles.single : styles.split}>
          <div className={styles.left}>
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={isPlanner ? t('toss.findPlanner') : t('toss.find')}
            />
            <div className={styles.list}>
              {error ? (
                <p className={styles.center}>{error}</p>
              ) : !data ? (
                <div className={styles.center}>
                  <Spinner />
                </div>
              ) : isPlanner ? (
                !plannersShown.length ? (
                  <p className={styles.center}>
                    {data.planners.length ? t('ui.noMatch') : t('toss.noPlannerRank')}
                  </p>
                ) : (
                  plannersShown.map((p) => {
                    const off = data.plannerEmpId === p.employeeId;
                    const pick = () => !off && setPlanner(p.employeeId);
                    const no = p.areaRank ?? p.rank;
                    return (
                      // 안에 프로필 칩(버튼)이 있어 줄은 div로 — 칩을 누르면 프로필만 열린다
                      <div
                        key={p.employeeId}
                        role="button"
                        tabIndex={off ? -1 : 0}
                        aria-disabled={off}
                        className={`${styles.row} ${planner === p.employeeId ? styles.on : ''} ${off ? styles.rowOff : ''}`}
                        onClick={pick}
                        onKeyDown={(e) =>
                          (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick())
                        }
                      >
                        <span className={styles.main}>
                          {no != null && (
                            <i className={p.areaRank != null ? styles.tagPick : styles.rankNo}>
                              {t('toss.areaRankN', { v0: no })}
                            </i>
                          )}
                          <EmployeeChip emp={p.employee} />
                          {off && <i className={styles.tagArea}>{t('toss.current')}</i>}
                        </span>
                        <span className={styles.km} title={p.areas.join(', ')}>
                          {p.areas.length
                            ? p.areas.length > 3
                              ? t('toss.areasMore', {
                                  v0: p.areas.slice(0, 3).join(' · '),
                                  v1: p.areas.length - 3,
                                })
                              : p.areas.join(' · ')
                            : t('toss.noAreas')}
                        </span>
                      </div>
                    );
                  })
                )
              ) : !shown.length ? (
                <p className={styles.center}>
                  {tab === 'rank' && !ordered.length ? t('toss.noBranchRank') : t('ui.noMatch')}
                </p>
              ) : (
                shown.map((b) => (
                  <button
                    key={b.orgUnitId}
                    type="button"
                    disabled={b.closed}
                    className={`${styles.row} ${picked === b.orgUnitId ? styles.on : ''}`}
                    onClick={() => setPicked(b.orgUnitId)}
                  >
                    <span className={styles.main}>
                      {mode === 'estimate' && tab === 'rank' && isDirect(b) ? (
                        <i className={styles.tagPick}>{t('toss.directFirst')}</i>
                      ) : b.areaRank != null ? (
                        <i className={styles.tagPick}>{t('toss.areaRankN', { v0: b.areaRank })}</i>
                      ) : (
                        b.rank != null && (
                          <em className={styles.rankNo}>{t('toss.rankN', { v0: b.rank })}</em>
                        )
                      )}
                      <b>{b.name}</b>
                      {tab === 'near' && recommended.has(b.orgUnitId) && (
                        <i className={styles.tagPick}>{t('toss.recommended')}</i>
                      )}
                      {b.territory && <i className={styles.tagArea}>{t('toss.territory')}</i>}
                      {b.closed && <i className={styles.tagClosed}>{t('toss.closed')}</i>}
                      {b.rejected && <i className={styles.tagRejected}>{t('toss.rejected')}</i>}
                    </span>
                    <span className={styles.km}>
                      {b.distanceKm != null ? t('toss.km', { v0: b.distanceKm }) : ''}
                    </span>
                    {b.addr && <span className={styles.addr}>{b.addr}</span>}
                  </button>
                ))
              )}
            </div>
          </div>
          {!isPlanner && (
            <TossMap
              from={data?.from ?? null}
              branches={shown}
              picked={picked}
              recommended={recommended}
              onPick={setPicked}
              fromLabel={t('toss.origin')}
              kmLabel={(v) => t('toss.km', { v0: v })}
            />
          )}
        </div>
        {!isPlanner && (
          <div className={styles.legend}>
            <span style={{ ['--c' as string]: COLOR.from }}>{t('toss.origin')}</span>
            <span style={{ ['--c' as string]: COLOR.pick }}>{t('toss.recommended')}</span>
            <span style={{ ['--c' as string]: COLOR.normal }}>{t('toss.branch')}</span>
            <span style={{ ['--c' as string]: COLOR.closed }}>{t('toss.closed')}</span>
            <span style={{ ['--c' as string]: COLOR.picked }}>{t('toss.selected')}</span>
          </div>
        )}
        <div className={styles.foot}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isPlanner ? !planner : !picked}
            loading={busy}
            onClick={() => void submit()}
          >
            {isPlanner
              ? targetPlanner
                ? t('toss.assignTo', { v0: targetPlanner.name })
                : t('toss.assign')
              : target
                ? t('toss.submitTo', { v0: target.name })
                : t('toss.submit')}
          </Button>
        </div>
      </div>
      {editKind && (
        <TossRankEditor kind={editKind} open onClose={() => setEditKind(null)} onSaved={load} />
      )}
    </Modal>
  );
}

/** 넘기기 지도 — 출발지(빨강)와 지점(추천 초록·마감 회색·고른 지점 주황). 점을 누르면 그 지점을 고른다 */
function TossMap({
  from,
  branches,
  picked,
  recommended,
  onPick,
  fromLabel,
  kmLabel,
}: {
  from: { lat: number; lng: number } | null;
  branches: Suggestion[];
  picked: string | null;
  recommended: Set<string>;
  onPick: (id: string) => void;
  fromLabel: string;
  kmLabel: (v: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef('');

  useEffect(() => {
    if (!box.current || mapRef.current) return;
    const map = L.map(box.current, { zoomControl: true, attributionControl: true, minZoom: 6 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 13,
      opacity: 0.7,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    map.setView([36.4, 127.8], 7);
    layer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layer.current = null;
      fitted.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const g = layer.current;
    if (!map || !g) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    const sel = branches.find((b) => b.orgUnitId === picked);
    if (from && sel?.lat != null && sel.lng != null)
      L.polyline(
        [
          [from.lat, from.lng],
          [sel.lat, sel.lng],
        ],
        { color: COLOR.picked, weight: 2, dashArray: '4 4' },
      ).addTo(g);
    // 가까운(위쪽) 지점이 위에 그려지도록 거꾸로
    for (const b of [...branches].reverse()) {
      if (b.lat == null || b.lng == null) continue;
      const on = b.orgUnitId === picked;
      const color = on
        ? COLOR.picked
        : b.closed
          ? COLOR.closed
          : recommended.has(b.orgUnitId)
            ? COLOR.pick
            : COLOR.normal;
      const m = L.circleMarker([b.lat, b.lng], {
        radius: on ? 9 : 6,
        color: '#fff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.95,
      });
      const label = [
        b.rank != null ? `${b.rank}.` : '',
        b.name,
        b.distanceKm != null ? `· ${kmLabel(b.distanceKm)}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      m.bindTooltip(label, { direction: 'top', offset: [0, -6], permanent: on });
      if (!b.closed) m.on('click', () => onPick(b.orgUnitId));
      m.addTo(g);
      pts.push([b.lat, b.lng]);
    }
    if (from) {
      L.circleMarker([from.lat, from.lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: COLOR.from,
        fillOpacity: 1,
      })
        .bindTooltip(fromLabel, { direction: 'top', offset: [0, -6], permanent: true })
        .addTo(g);
    }
    // 처음(또는 목록이 바뀔 때)만 맞춘다 — 출발지와 가까운 지점 몇 곳이 보이게
    const key = `${from?.lat},${from?.lng}|${branches.map((b) => b.orgUnitId).join(',')}`;
    if (fitted.current === key) return;
    fitted.current = key;
    // 출발지와 가까운(목록 위쪽) 지점 5곳이 보이게 — 출발지를 모르면 전체
    const near = branches
      .filter((b) => b.lat != null && b.lng != null)
      .slice(0, from ? 5 : undefined)
      .map((b) => [b.lat!, b.lng!] as L.LatLngExpression);
    const focus: L.LatLngExpression[] = from ? [[from.lat, from.lng], ...near] : near;
    if (focus.length) map.fitBounds(L.latLngBounds(focus), { padding: [28, 28], maxZoom: 11 });
  }, [from, branches, picked, recommended, onPick, fromLabel, kmLabel]);

  return <div ref={box} className={styles.map} />;
}
