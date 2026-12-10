import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Combobox } from '@sunghoon_lee/akron-ui';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { branchColor, loadSigungu, type SigunguRegion } from '../lib/sigunguGeo';
import {
  Button,
  Input,
  ListPage,
  SearchInput,
  SegmentedControl,
  Spinner,
  useToast,
} from '../components/ui';
import styles from './BranchTerritory.module.css';

interface Row {
  sido: string;
  sigungu: string;
  dong: string;
  rank: number;
  orgUnitId: string | null;
  employeeId: string | null;
  name: string;
}
interface Owner {
  /** 가맹점 id 또는 직원 id */
  id: string;
  kind: 'branch' | 'planner';
  name: string;
}
interface Group {
  dong: string;
  items: Owner[];
}
interface Candidate {
  id: string;
  name: string;
  sub: string | null;
}

const UNASSIGNED = '#c7c7cc';
const AREA_ZOOM = 10;
const escapeHtml = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const ownerOf = (r: Row): Owner => ({
  id: r.orgUnitId ?? r.employeeId ?? '',
  kind: r.orgUnitId ? 'branch' : 'planner',
  name: r.name,
});
/** 순위표(줄들) → 구 전체 + 동마다 묶음. 구 전체가 맨 위 */
const toGroups = (rows: Row[]): Group[] => {
  const m = new Map<string, Owner[]>();
  for (const r of [...rows].sort((a, b) => a.rank - b.rank))
    m.set(r.dong, [...(m.get(r.dong) ?? []), ownerOf(r)]);
  return [...m.entries()]
    .sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[0].localeCompare(b[0], 'ko')))
    .map(([dong, items]) => ({ dong, items }));
};
/** 그 구역의 대표(1순위) — 구 전체 1순위, 없으면 동 1순위 중 가장 많은 쪽 */
const topOf = (groups: Group[]): Owner | null => {
  const gu = groups.find((g) => g.dong === '')?.items[0];
  if (gu) return gu;
  const tally = new Map<string, { o: Owner; n: number }>();
  for (const g of groups) {
    const o = g.items[0];
    if (!o) continue;
    const t = tally.get(o.id) ?? { o, n: 0 };
    t.n += 1;
    tally.set(o.id, t);
  }
  return [...tally.values()].sort((a, b) => b.n - a.n)[0]?.o ?? null;
};

/**
 * 지역별 토스 순위 — 시·군·구(또는 동)마다 1순위·2순위…(가맹점·본사 플래너)를 지도에서 보고 고친다.
 * 지도는 그 구역의 1순위 색. 구역을 누르면 왼쪽에 순위표가 열린다(구 전체 + 동마다).
 * 토스할 때 출발지의 동 순위표 → 구 전체 순위표 순으로 추천한다. 옛 CS의 지역별 순위표를 옮긴 것.
 */
export function AreaRankMap() {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const editable = can('LEAD.TOSS');
  const [, setParams] = useSearchParams();
  const [regions, setRegions] = useState<SigunguRegion[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cands, setCands] = useState<{ branch: Candidate[]; planner: Candidate[] }>({
    branch: [],
    planner: [],
  });
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Group[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const [newDong, setNewDong] = useState('');

  const load = useCallback(async () => {
    try {
      const [geo, list] = await Promise.all([loadSigungu(), api<Row[]>('/area-toss-ranks')]);
      setRegions(geo);
      setRows(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!editable) return;
    Promise.all([
      api<Candidate[]>('/toss-ranks/BRANCH/candidates'),
      api<Candidate[]>('/toss-ranks/PLANNER/candidates'),
    ])
      .then(([branch, planner]) => setCands({ branch, planner }))
      .catch(() => undefined);
  }, [editable]);

  const byRegion = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const k = `${r.sido}|${r.sigungu}`;
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return new Map([...m.entries()].map(([k, v]) => [k, toGroups(v)]));
  }, [rows]);
  const tops = useMemo(
    () => new Map([...byRegion.entries()].map(([k, g]) => [k, topOf(g)])),
    [byRegion],
  );
  const colorOf = useMemo(() => {
    const ids = [...new Set([...tops.values()].filter(Boolean).map((o) => o!.id))].sort();
    return new Map(ids.map((id, i) => [id, branchColor(i)]));
  }, [tops]);

  // ── 지도 ──
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layers = useRef<Map<string, L.Polygon>>(new Map());
  const labels = useRef<L.LayerGroup | null>(null);
  const cull = useRef<() => void>(() => undefined);
  const live = useRef({ dirty });
  live.current = { dirty };
  const pick = useRef<(key: string) => void>(() => undefined);
  pick.current = (key) => {
    if (live.current.dirty) {
      toast({ type: 'warning', title: t('terr.leaveUnsaved') });
      return;
    }
    setSel(key);
    setDraft((byRegion.get(key) ?? []).map((g) => ({ dong: g.dong, items: [...g.items] })));
    setNewDong('');
  };

  useEffect(() => {
    if (!regions || !box.current || mapRef.current) return;
    const map = L.map(box.current, { zoomControl: true, attributionControl: true, minZoom: 6 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 13,
      opacity: 0.5,
      attribution: '&copy; OpenStreetMap · 통계청 행정구역(2018)',
    }).addTo(map);
    const group = L.featureGroup().addTo(map);
    for (const r of regions) {
      const poly = L.polygon(r.polygons, { weight: 0.7, color: '#ffffff', fillOpacity: 0.55 });
      poly.on('click', () => pick.current(r.key));
      poly.addTo(group);
      layers.current.set(r.key, poly);
    }
    map.fitBounds(group.getBounds(), { padding: [12, 12] });
    labels.current = L.layerGroup().addTo(map);
    map.on('zoomend', () => cull.current());
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layers.current.clear();
      labels.current = null;
    };
  }, [regions]);

  // 색·이름표 — 그 구역 1순위의 색과 이름. 크게 보면 '구 · 1순위(+몇 곳)'
  useEffect(() => {
    const map = mapRef.current;
    const lg = labels.current;
    if (!regions || !map || !lg) return;
    lg.clearLayers();
    const marks: { m: L.Marker; far: string; near: string; n: number }[] = [];
    for (const r of regions) {
      const poly = layers.current.get(r.key);
      if (!poly) continue;
      const groups = byRegion.get(r.key) ?? [];
      const top = tops.get(r.key) ?? null;
      const on = sel === r.key;
      poly.setStyle({
        fillColor: top ? (colorOf.get(top.id) ?? UNASSIGNED) : UNASSIGNED,
        fillOpacity: on ? 0.85 : 0.55,
        color: on ? '#111111' : '#ffffff',
        weight: on ? 1.6 : 0.7,
      });
      poly.unbindTooltip();
      const n = groups.reduce((a, g) => a + g.items.length, 0);
      const dongs = groups.filter((g) => g.dong).length;
      poly.bindTooltip(
        top
          ? `${r.sido} ${r.name} · ${t('terr.rankTip', { v0: top.name, v1: n })}` +
              (dongs ? ` · ${t('terr.dongN', { v0: dongs })}` : '')
          : `${r.sido} ${r.name} · ${t('terr.rankNone')}`,
        { sticky: true },
      );
      if (!top) continue;
      const m = L.marker(r.center, { interactive: false, keyboard: false }).addTo(lg);
      marks.push({
        m,
        far: top.name,
        near: `${r.name} · ${top.name}${dongs ? ` (${t('terr.dongN', { v0: dongs })})` : ''}`,
        n,
      });
      m.options.title = colorOf.get(top.id) ?? UNASSIGNED;
    }
    marks.sort((a, b) => b.n - a.n);
    cull.current = () => {
      const near = map.getZoom() >= AREA_ZOOM;
      const taken: { x: number; y: number; w: number }[] = [];
      for (const k of marks) {
        const text = near ? k.near : k.far;
        const w = text.length * (near ? 10 : 12) + 16;
        const p = map.latLngToContainerPoint(k.m.getLatLng());
        const hit = taken.some(
          (x) => Math.abs(x.x - p.x) < (x.w + w) / 2 && Math.abs(x.y - p.y) < 20,
        );
        k.m.setIcon(
          L.divIcon({
            className: '',
            iconSize: [0, 0],
            html: hit
              ? ''
              : `<span class="${near ? styles.areaLabel : styles.ownerLabel}" style="--c:${k.m.options.title}">${escapeHtml(text)}</span>`,
          }),
        );
        if (!hit) taken.push({ x: p.x, y: p.y, w });
      }
    };
    cull.current();
  }, [regions, byRegion, tops, colorOf, sel, t]);

  const region = regions?.find((r) => r.key === sel) ?? null;
  const edit = (fn: (g: Group[]) => Group[]) => {
    setDraft((prev) => fn(prev.map((g) => ({ dong: g.dong, items: [...g.items] }))));
    setDirty(true);
  };
  const move = (gi: number, i: number, d: -1 | 1) =>
    edit((g) => {
      const list = g[gi].items;
      const j = i + d;
      if (j < 0 || j >= list.length) return g;
      [list[i], list[j]] = [list[j], list[i]];
      return g;
    });
  const addOwner = (gi: number, o: Owner) =>
    edit((g) => {
      if (!g[gi].items.some((x) => x.id === o.id)) g[gi].items.push(o);
      return g;
    });
  const addGroup = (dong: string) => {
    const name = dong.trim();
    if (draft.some((g) => g.dong === name)) return;
    edit((g) => [...g, { dong: name, items: [] }]);
    setNewDong('');
  };
  const save = async () => {
    if (!region) return;
    setSaving(true);
    try {
      await api('/area-toss-ranks/region', {
        method: 'PUT',
        body: JSON.stringify({
          sido: region.sido,
          sigungu: region.name,
          groups: draft
            .filter((g) => g.items.length)
            .map((g) => ({
              dong: g.dong,
              items: g.items.map((o) =>
                o.kind === 'branch' ? { orgUnitId: o.id } : { employeeId: o.id },
              ),
            })),
        }),
      });
      setDirty(false);
      await load();
      toast({
        type: 'success',
        title: t('terr.rankSaved', { v0: `${region.sido} ${region.name}` }),
      });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('terr.saveFailed') });
    } finally {
      setSaving(false);
    }
  };
  const close = () => {
    setSel(null);
    setDirty(false);
  };

  const options = useMemo(
    () => [
      ...cands.planner.map((c) => ({
        value: `planner:${c.id}`,
        label: `${c.name} · ${t('terr.planner')}`,
      })),
      ...cands.branch.map((c) => ({ value: `branch:${c.id}`, label: c.name })),
    ],
    [cands, t],
  );
  const nameOf = useMemo(
    () =>
      new Map<string, string>([
        ...cands.planner.map((c) => [`planner:${c.id}`, c.name] as const),
        ...cands.branch.map((c) => [`branch:${c.id}`, c.name] as const),
      ]),
    [cands],
  );
  const term = q.trim();
  const listed = (regions ?? [])
    .filter((r) => byRegion.has(r.key))
    .filter(
      (r) =>
        !term ||
        `${r.sido} ${r.name}`.includes(term) ||
        (byRegion.get(r.key) ?? []).some(
          (g) => g.dong.includes(term) || g.items.some((o) => o.name.includes(term)),
        ),
    );

  return (
    <ListPage fit title={t('terr.titleRank')} subtitle={t('terr.subRank')}>
      <div className={`${styles.body} ${styles.bodyWide}`}>
        <aside className={styles.side}>
          <SegmentedControl
            value="rank"
            onChange={(v) => {
              if (v !== 'branch') return;
              if (dirty) {
                toast({ type: 'warning', title: t('terr.leaveUnsaved') });
                return;
              }
              setParams({});
            }}
            options={[
              { value: 'branch', label: t('terr.kindBranch') },
              { value: 'rank', label: t('terr.kindRank') },
            ]}
          />
          {!region ? (
            <>
              <SearchInput value={q} onChange={setQ} placeholder={t('terr.findRank')} />
              <div className={styles.summary}>
                {t('terr.rankSummary', { v0: byRegion.size, v1: regions?.length ?? 0 })}
              </div>
              <div className={styles.list}>
                {listed.map((r) => {
                  const g = byRegion.get(r.key) ?? [];
                  const top = tops.get(r.key);
                  return (
                    <button
                      key={r.key}
                      type="button"
                      className={styles.item}
                      onClick={() => {
                        pick.current(r.key);
                        const poly = layers.current.get(r.key);
                        if (poly)
                          mapRef.current?.flyToBounds(poly.getBounds(), {
                            padding: [60, 60],
                            maxZoom: 11,
                            duration: 0.6,
                          });
                      }}
                    >
                      <i
                        className={styles.dot}
                        style={{ background: top ? colorOf.get(top.id) : UNASSIGNED }}
                      />
                      <span className={styles.name}>
                        {r.sido} {r.name}
                      </span>
                      <span className={styles.count}>
                        {top?.name}
                        {g.filter((x) => x.dong).length
                          ? ` · ${t('terr.dongN', { v0: g.filter((x) => x.dong).length })}`
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className={styles.hint}>{t('terr.hintRank')}</p>
            </>
          ) : (
            <>
              <div className={styles.rankHead}>
                <b>
                  {region.sido} {region.name}
                </b>
                <button type="button" className={styles.iconBtn} onClick={close} aria-label="close">
                  <X size={15} />
                </button>
              </div>
              <div className={styles.list}>
                {!draft.length && <p className={styles.hint}>{t('terr.rankEmpty')}</p>}
                {draft.map((g, gi) => (
                  <section key={g.dong || '__gu'} className={styles.rankGroup}>
                    <header>
                      <b>{g.dong || t('terr.wholeGu')}</b>
                      {editable && (
                        <button
                          type="button"
                          className={styles.iconBtn}
                          title={t('toss.remove')}
                          onClick={() => edit((x) => x.filter((_, i) => i !== gi))}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </header>
                    {g.items.map((o, i) => (
                      <div key={o.id} className={styles.rankRow}>
                        <em>{i + 1}</em>
                        <span className={styles.name}>{o.name}</span>
                        <i
                          className={o.kind === 'planner' ? styles.chipPlanner : styles.chipBranch}
                        >
                          {o.kind === 'planner' ? t('terr.planner') : t('terr.branch')}
                        </i>
                        {editable && (
                          <>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              disabled={i === 0}
                              title={t('toss.up')}
                              onClick={() => move(gi, i, -1)}
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              disabled={i === g.items.length - 1}
                              title={t('toss.down')}
                              onClick={() => move(gi, i, 1)}
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title={t('toss.remove')}
                              onClick={() =>
                                edit((x) => {
                                  x[gi].items.splice(i, 1);
                                  return x;
                                })
                              }
                            >
                              <X size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                    {editable && (
                      <Combobox
                        key={`${g.dong}-${g.items.length}`}
                        value={null}
                        onChange={(v) => {
                          if (!v) return;
                          const [kind, id] = v.split(':') as ['branch' | 'planner', string];
                          addOwner(gi, { id, kind, name: nameOf.get(v) ?? '' });
                        }}
                        options={options.filter(
                          (o) => !g.items.some((x) => `${x.kind}:${x.id}` === o.value),
                        )}
                        placeholder={t('terr.addOwner', { v0: g.items.length + 1 })}
                        searchPlaceholder={t('toss.addFind')}
                        emptyMessage={t('ui.noMatch')}
                      />
                    )}
                  </section>
                ))}
              </div>
              {editable && (
                <>
                  <div className={styles.rankAdd}>
                    {!draft.some((g) => g.dong === '') && (
                      <Button variant="outline" size="sm" onClick={() => addGroup('')}>
                        <Plus size={13} /> {t('terr.wholeGu')}
                      </Button>
                    )}
                    <Input
                      value={newDong}
                      onChange={(e) => setNewDong(e.target.value)}
                      placeholder={t('terr.dongPh')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newDong.trim()) addGroup(newDong);
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!newDong.trim()}
                      onClick={() => addGroup(newDong)}
                    >
                      <Plus size={13} /> {t('terr.addDong')}
                    </Button>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!dirty}
                    loading={saving}
                    onClick={() => void save()}
                  >
                    {t('terr.save')}
                  </Button>
                </>
              )}
              <p className={styles.hint}>{t('terr.hintRankEdit')}</p>
            </>
          )}
        </aside>
        <div className={styles.mapWrap}>
          {error ? (
            <div className={styles.center}>{error}</div>
          ) : !regions ? (
            <div className={styles.center}>
              <Spinner />
            </div>
          ) : null}
          <div ref={box} className={styles.map} />
        </div>
      </div>
    </ListPage>
  );
}
