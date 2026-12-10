import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Eraser, Wand2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { useOrgUnits } from '../lib/orgUnits';
import { autoAssign, branchColor, loadSigungu, type SigunguRegion } from '../lib/sigunguGeo';
import {
  Button,
  ConfirmModal,
  ListPage,
  SearchInput,
  SegmentedControl,
  Spinner,
  useToast,
} from '../components/ui';
import styles from './BranchTerritory.module.css';

const CLEAR = '__clear';
const UNASSIGNED = '#c7c7cc';
/** 이 배율부터 구역마다 이름표(그 아래는 지점·플래너마다 하나) */
const AREA_ZOOM = 10;
const escapeHtml = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/**
 * 지점 담당 영역 — 시·군·구를 지점에 배정하는 지도.
 * 왼쪽에서 지점(붓)을 고르고 지도에서 구역을 누르면 그 지점으로 칠한다. [지우기]로 배정을 뺀다.
 * 붓 없이 구역을 누르면 그 구역의 지점을 붓으로 고른다. 저장해야 반영된다.
 * 상담 콘솔은 출발지 주소의 구역으로 담당 지점(마감 달력)을 자동으로 고른다.
 * [플래너] 탭 — 같은 방식으로 구역을 본사 플래너(배분 순위의 플래너)에게. 상담 토스 때 그 플래너를 먼저 추천.
 */
export default function BranchTerritory() {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const canPlanner = can('LEAD.TOSS');
  const kind: 'branch' | 'planner' =
    params.get('kind') === 'planner' && canPlanner ? 'planner' : 'branch';
  const editable = kind === 'planner' ? canPlanner : can('ORG_UNIT.UPDATE');
  const { units } = useOrgUnits();
  const [planners, setPlanners] = useState<{ id: string; name: string; sub: string }[]>([]);
  useEffect(() => {
    if (kind !== 'planner') return;
    api<{ id: string; name: string; sub: string; inactive: boolean }[]>('/toss-ranks/PLANNER')
      .then((r) => setPlanners(r.filter((x) => !x.inactive)))
      .catch(() => setPlanners([]));
  }, [kind]);
  /** 칠할 대상 — 지점 또는 플래너 */
  const branches = useMemo(
    () =>
      kind === 'planner'
        ? planners
        : units
            .filter((u) => u.type === 'BRANCH' && u.isActive)
            .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    [units, kind, planners],
  );
  const base = kind === 'planner' ? '/planner-territories' : '/branch-territories';
  const ownerKey = kind === 'planner' ? 'employeeId' : 'orgUnitId';
  const colorOf = useMemo(
    () => new Map(branches.map((b, i) => [b.id, branchColor(i)])),
    [branches],
  );
  const nameOf = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const [regions, setRegions] = useState<SigunguRegion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 서버에 저장된 배정 / 지금 화면의 배정 */
  const [saved, setSaved] = useState<Map<string, string>>(new Map());
  const [assign, setAssign] = useState<Map<string, string>>(new Map());
  const [brush, setBrush] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [geo, rows] = await Promise.all([
        loadSigungu(),
        api<({ sido: string; sigungu: string } & Record<string, string>)[]>(base),
      ]);
      const m = new Map(rows.map((r) => [`${r.sido}|${r.sigungu}`, r[ownerKey]]));
      setRegions(geo);
      setSaved(m);
      setAssign(new Map(m));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [base, ownerKey]);
  useEffect(() => {
    setBrush(null);
    void load();
  }, [load]);

  /** 바뀐 구역(저장 전) */
  const changes = useMemo(() => {
    if (!regions) return [];
    return regions
      .filter((r) => (assign.get(r.key) ?? null) !== (saved.get(r.key) ?? null))
      .map((r) => ({ sido: r.sido, sigungu: r.name, [ownerKey]: assign.get(r.key) ?? null }));
  }, [regions, assign, saved, ownerKey]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const id of assign.values()) c.set(id, (c.get(id) ?? 0) + 1);
    return c;
  }, [assign]);

  // ── 지도 ──
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layers = useRef<Map<string, L.Polygon>>(new Map());
  /** 이름표 — 멀리서는 지점·플래너마다 하나, 가까이(구 단위)에서는 구역마다 */
  const ownerLabels = useRef<L.LayerGroup | null>(null);
  const areaLabels = useRef<L.LayerGroup | null>(null);
  /** 겹치는 이름표 숨기기 — 넓은 영역(구역 많은 쪽)부터 자리를 잡는다 */
  const cull = useRef<() => void>(() => undefined);
  // 지도 이벤트가 최신 값을 보도록
  const live = useRef({ brush, assign, editable });
  live.current = { brush, assign, editable };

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
      poly.on('click', () => {
        const { brush: b, assign: a, editable: ok } = live.current;
        if (!b || !ok) {
          setBrush(a.get(r.key) ?? null);
          return;
        }
        setAssign((prev) => {
          const next = new Map(prev);
          if (b === CLEAR) next.delete(r.key);
          else next.set(r.key, b);
          return next;
        });
      });
      poly.addTo(group);
      layers.current.set(r.key, poly);
    }
    map.fitBounds(group.getBounds(), { padding: [12, 12] });
    ownerLabels.current = L.layerGroup().addTo(map);
    areaLabels.current = L.layerGroup();
    const byZoom = () => {
      const near = map.getZoom() >= AREA_ZOOM;
      const [show, hide] = near
        ? [areaLabels.current, ownerLabels.current]
        : [ownerLabels.current, areaLabels.current];
      if (hide && map.hasLayer(hide)) map.removeLayer(hide);
      if (show && !map.hasLayer(show)) map.addLayer(show);
    };
    map.on('zoomend', () => {
      byZoom();
      cull.current();
    });
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layers.current.clear();
      ownerLabels.current = null;
      areaLabels.current = null;
    };
  }, [regions]);

  // 이름표 — 지점·플래너 이름을 그 영역 위에 바로 보이게
  useEffect(() => {
    const og = ownerLabels.current;
    const ag = areaLabels.current;
    if (!regions || !og || !ag) return;
    og.clearLayers();
    ag.clearLayers();
    const label = (at: [number, number], text: string, color: string, small: boolean) =>
      L.marker(at, {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: '',
          iconSize: [0, 0],
          html: `<span class="${small ? styles.areaLabel : styles.ownerLabel}" style="--c:${color}">${escapeHtml(text)}</span>`,
        }),
      });
    const own = new Map<string, SigunguRegion[]>();
    for (const r of regions) {
      const id = assign.get(r.key);
      if (!id) continue;
      if (!own.has(id)) own.set(id, []);
      own.get(id)!.push(r);
      label(
        r.center,
        `${r.name} · ${nameOf.get(id) ?? '?'}`,
        colorOf.get(id) ?? UNASSIGNED,
        true,
      ).addTo(ag);
    }
    const marks: { m: L.Marker; n: number; w: number }[] = [];
    for (const [id, rs] of own) {
      // 맡은 구역들의 한가운데에서 가장 가까운 구역 위에 — 영역 밖으로 떨어지지 않게
      const my = rs.reduce((a, r) => a + r.center[0], 0) / rs.length;
      const mx = rs.reduce((a, r) => a + r.center[1], 0) / rs.length;
      const at = rs.reduce((b, r) =>
        (r.center[0] - my) ** 2 + (r.center[1] - mx) ** 2 <
        (b.center[0] - my) ** 2 + (b.center[1] - mx) ** 2
          ? r
          : b,
      ).center;
      const text = nameOf.get(id) ?? '?';
      const m = label(at, text, colorOf.get(id) ?? UNASSIGNED, false).addTo(og);
      marks.push({ m, n: rs.length, w: text.length * 12 + 16 });
    }
    marks.sort((a, b) => b.n - a.n);
    const run = (kind: 'owner' | 'area') => {
      const map = mapRef.current;
      if (!map) return;
      const list =
        kind === 'owner' ? marks : (ag.getLayers() as L.Marker[]).map((m) => ({ m, n: 0, w: 120 }));
      const taken: { x: number; y: number; w: number }[] = [];
      for (const k of list) {
        const p = map.latLngToContainerPoint(k.m.getLatLng());
        const hit = taken.some(
          (t) => Math.abs(t.x - p.x) < (t.w + k.w) / 2 && Math.abs(t.y - p.y) < 20,
        );
        k.m.setOpacity(hit ? 0 : 1);
        if (!hit) taken.push({ x: p.x, y: p.y, w: k.w });
      }
    };
    cull.current = () => {
      run('owner');
      run('area');
    };
    cull.current();
  }, [regions, assign, colorOf, nameOf]);

  /** 목록에서 고르면 그 지점·플래너의 영역으로 지도를 옮긴다 */
  const focusOwner = (id: string) => {
    const map = mapRef.current;
    if (!map || !regions) return;
    const keys = regions.filter((r) => assign.get(r.key) === id).map((r) => r.key);
    if (!keys.length) return;
    const b = L.latLngBounds([]);
    for (const k of keys) {
      const poly = layers.current.get(k);
      if (poly) b.extend(poly.getBounds());
    }
    if (b.isValid()) map.flyToBounds(b, { padding: [40, 40], maxZoom: 11, duration: 0.6 });
  };

  // 색·툴팁을 배정에 맞춘다 — 붓으로 고른 지점은 진하게, 나머지는 옅게
  useEffect(() => {
    if (!regions) return;
    for (const r of regions) {
      const poly = layers.current.get(r.key);
      if (!poly) continue;
      const id = assign.get(r.key);
      const focus = !brush || brush === CLEAR || brush === id;
      poly.setStyle({
        fillColor: id ? (colorOf.get(id) ?? UNASSIGNED) : UNASSIGNED,
        fillOpacity: focus ? (brush && brush !== CLEAR ? 0.8 : 0.55) : 0.18,
        color: brush && brush === id ? '#111111' : '#ffffff',
        weight: brush && brush === id ? 1.4 : 0.7,
      });
      poly.unbindTooltip();
      poly.bindTooltip(
        `${r.sido} ${r.name} · ${id ? (nameOf.get(id) ?? t('terr.unknown')) : t('terr.none')}`,
        { sticky: true },
      );
    }
  }, [regions, assign, brush, colorOf, nameOf, t]);

  const save = async () => {
    if (!changes.length) return;
    setSaving(true);
    try {
      await api(base, { method: 'PUT', body: JSON.stringify({ items: changes }) });
      setSaved(new Map(assign));
      toast({ type: 'success', title: t('terr.saved', { v0: changes.length }) });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('terr.saveFailed') });
    } finally {
      setSaving(false);
    }
  };
  const runAuto = () => {
    if (!regions) return;
    const next = autoAssign(regions, branches, assign);
    const filled = next.size - assign.size;
    setAssign(next);
    setAutoOpen(false);
    toast({ type: 'success', title: t('terr.autoDone', { v0: filled }) });
  };

  const shown = branches.filter((b) => !q.trim() || b.name.includes(q.trim()));
  const unassigned = regions ? regions.length - assign.size : 0;

  return (
    <ListPage
      fit
      title={kind === 'planner' ? t('terr.titlePlanner') : t('terr.title')}
      subtitle={kind === 'planner' ? t('terr.subPlanner') : t('terr.sub')}
      actions={
        editable ? (
          <div className={styles.actions}>
            {kind === 'branch' && (
              <Button variant="outline" size="sm" onClick={() => setAutoOpen(true)}>
                <Wand2 size={14} /> {t('terr.auto')}
              </Button>
            )}
            {changes.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setAssign(new Map(saved))}>
                {t('terr.revert')}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!changes.length}
              loading={saving}
              onClick={() => void save()}
            >
              {changes.length ? t('terr.saveN', { v0: changes.length }) : t('terr.save')}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className={styles.body}>
        <aside className={styles.side}>
          {canPlanner && (
            <SegmentedControl
              value={kind}
              onChange={(v) => {
                if (changes.length) {
                  toast({ type: 'warning', title: t('terr.leaveUnsaved') });
                  return;
                }
                setParams(v === 'planner' ? { kind: 'planner' } : {});
              }}
              options={[
                { value: 'branch', label: t('terr.kindBranch') },
                { value: 'planner', label: t('terr.kindPlanner') },
              ]}
            />
          )}
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={kind === 'planner' ? t('terr.findPlanner') : t('terr.findBranch')}
          />
          <div className={styles.summary}>
            {t('terr.summary', { v0: regions?.length ?? 0, v1: unassigned })}
          </div>
          <div className={styles.list}>
            {editable && (
              <button
                type="button"
                className={`${styles.item} ${brush === CLEAR ? styles.on : ''}`}
                onClick={() => setBrush(brush === CLEAR ? null : CLEAR)}
              >
                <Eraser size={13} className={styles.eraser} />
                <span className={styles.name}>{t('terr.clear')}</span>
              </button>
            )}
            {shown.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`${styles.item} ${brush === b.id ? styles.on : ''}`}
                onClick={() => {
                  if (brush !== b.id) focusOwner(b.id);
                  setBrush(brush === b.id ? null : b.id);
                }}
              >
                <i className={styles.dot} style={{ background: colorOf.get(b.id) }} />
                <span className={styles.name}>{b.name}</span>
                <span className={styles.count}>{counts.get(b.id) ?? 0}</span>
              </button>
            ))}
          </div>
          {kind === 'planner' && !planners.length && (
            <p className={styles.hint}>{t('terr.noPlanner')}</p>
          )}
          <p className={styles.hint}>
            {editable
              ? kind === 'planner'
                ? t('terr.hintPlanner')
                : t('terr.hint')
              : t('terr.hintRead')}
          </p>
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
      <ConfirmModal
        open={autoOpen}
        title={t('terr.auto')}
        message={t('terr.autoBody', { v0: unassigned })}
        confirmLabel={t('terr.autoRun')}
        onConfirm={runAuto}
        onClose={() => setAutoOpen(false)}
      />
    </ListPage>
  );
}
