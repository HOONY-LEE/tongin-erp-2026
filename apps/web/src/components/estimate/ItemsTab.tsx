import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useMemo, useState, useRef, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { summarizeVolume, type MoveItemDef, type VolumeUnit } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, SegmentedControl, Select, useToast } from '../ui';
import { SaveBar, UnitField } from './parts';
import { roomLook } from './roomIcons';
import { useTabForm } from './useTabForm';
import { toNum, type EstimateDetailData, type EstimateLine, type TabProps } from './types';
import styles from './estimate.module.css';
import { VOLUME_UNIT_LABEL } from '../../i18n/codes';

interface ItemRow {
  uid: string;
  cbmItemId: string | null;
  itemName: string;
  itemNameEng: string;
  /** CBM 견적 — 물품마다 견적자가 직접 적는다(미리 채우지 않음) */
  cbm: string;
  /** 톤 견적 — 물품 수량(톤은 합계에서 한 번만 적는다) */
  qty: string;
  handling: string;
  memo: string;
}
interface RoomForm {
  uid: string;
  /** 방 종류(상품관리 › 방의 코드) — 추천 물품을 고르는 데 쓴다. 직접 만든 방은 없음 */
  roomKey: string | null;
  name: string;
  rows: ItemRow[];
}
interface ItemsForm {
  unit: VolumeUnit;
  /** 톤 견적의 전체 톤 */
  totalTon: string;
  rooms: RoomForm[];
}

const numText = (v: string | number | null | undefined) =>
  v == null || !Number(v) ? '' : String(Number(v));

/**
 * 물품을 아직 안 넣은 견적에 깔아 두는 방 — 국내에서 가장 흔한 집(방 3개 아파트) 기준.
 * [방 종류 코드, 이름(없으면 방 종류 이름)]. 지우거나 더 넣을 수 있다.
 */
const DEFAULT_ROOMS: [string, string | null][] = [
  ['MASTER', null],
  ['BED1', '방1'],
  ['BED1', '방2'],
  ['LIVING', null],
  ['KITCHEN', null],
  ['BATH', null],
  ['ENTRY', null],
];

/**
 * 서버 견적 → 화면 틀. 견적에 저장된 방을 그대로 펼친다(넣은 물품만).
 * 방을 하나도 저장하지 않은 견적이면 기본 방을 깐다.
 */
const derive = (d: EstimateDetailData): ItemsForm => {
  const roomDefs = d.moveCatalog.rooms;
  const used = new Set<string>();
  const fromLine = (l: EstimateLine): ItemRow => {
    used.add(l.id);
    return {
      uid: `l:${l.id}`,
      cbmItemId: l.cbmItemId,
      itemName: l.itemName,
      itemNameEng: l.itemNameEng ?? '',
      cbm: numText(l.cbm),
      qty: numText(l.qty) || '1',
      handling: l.handling,
      memo: l.memo ?? '',
    };
  };

  const rooms: RoomForm[] = [...d.zones]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((z) => ({
      uid: `z:${z.id}`,
      roomKey: z.roomKey,
      name: z.name,
      rows: d.lines.filter((l) => l.zoneId === z.id).map(fromLine),
    }));
  const loose = d.lines.filter((l) => !used.has(l.id));
  if (loose.length) {
    rooms.push({
      uid: 'loose',
      roomKey: null,
      name: i18n.t('est.uncategorized'),
      rows: loose.map(fromLine),
    });
  }
  if (!rooms.length) {
    const byCode = new Map(roomDefs.map((r) => [r.code, r]));
    DEFAULT_ROOMS.forEach(([code, name], i) => {
      const def = byCode.get(code);
      if (!def) return;
      rooms.push({ uid: `default:${i}`, roomKey: code, name: name ?? def.name, rows: [] });
    });
  }
  return { unit: d.volumeUnit ?? 'CBM', totalTon: numText(d.totalTon), rooms };
};

/** 같은 이름의 방이 있으면 번호를 붙인다(방 → 방2, 방3 …) */
const nextRoomName = (base: string, rooms: RoomForm[]) => {
  const re = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d*)$`);
  const nums = rooms
    .map((r) => re.exec(r.name.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => (m[1] ? Number(m[1]) : 1));
  return nums.length ? `${base}${Math.max(...nums) + 1}` : base;
};

let seq = 0;
const newUid = (p: string) => `${p}:new${++seq}`;

/**
 * 2. 물품정보 — 방을 넣고(기본 방이 깔려 있음), 방마다 물품을 추가해 부피(또는 수량)·처리방법·메모를 적는다.
 * 방 종류마다 추천 물품을 단추로 보여 준다(상품관리 › 방). 넣은 물품·방만 견적서에 나온다.
 */
export function ItemsTab({
  data,
  canEdit,
  onSaved,
  onDirtyChange,
  unitPref,
  roomPicker,
}: TabProps & {
  /** 방 추가 창을 화면이 따로 그린다(통인 FIELD — 아래에서 올라오는 창). 주면 '방 추가' 단추만 보인다 */
  roomPicker?: (p: {
    rooms: { code: string; name: string }[];
    onPick: (code: string | null, name: string) => void;
    onClose: () => void;
  }) => ReactNode;
  /** 앱 설정에서 고른 단위 — 주면 이 화면에 CBM·톤 고르기를 띄우지 않는다(통인 FIELD) */
  unitPref?: VolumeUnit;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useTabForm(data, derive, onDirtyChange);
  const [saving, setSaving] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [picking, setPicking] = useState(false);
  /** 방금 넣은 방 — 화면 가운데로 데려온다 */
  const added = useRef<string | null>(null);
  const catalog = data.moveCatalog;
  const itemByName = useMemo(() => new Map(catalog.items.map((i) => [i.name, i])), [catalog]);
  const itemById = useMemo(() => new Map(catalog.items.map((i) => [i.id, i])), [catalog]);
  const roomDefByCode = useMemo(() => new Map(catalog.rooms.map((r) => [r.code, r])), [catalog]);
  const buckets = useMemo(
    () => Object.fromEntries(catalog.handlings.map((h) => [h.code, h.bucket])),
    [catalog],
  );
  const handlingOptions = catalog.handlings.map((h) => ({
    value: h.code,
    label: h.isActive ? h.name : t('est.inactive', { v0: h.name }),
  }));
  const firstHandling = catalog.handlings[0]?.code ?? 'CARRY';
  // 물품을 저장한 적 없는 견적만 앱 설정의 단위를 따른다 — 적어 둔 견적의 물량이 바뀌지 않게
  const blank = !data.lines.length && !Number(data.totalTon ?? 0);
  const unit = (blank && unitPref) || form.unit;
  const isTon = unit === 'TON';
  // 톤 견적은 물품마다 수량(개)을 적고, 톤은 합계에서 한 번만
  const unitText = isTon ? t('est.ea') : VOLUME_UNIT_LABEL[unit];
  const valueKey = isTon ? 'qty' : 'cbm';

  // 펼침 상태는 입력값이 아니라서 따로 둔다(저장 안 됨 판정에 섞이지 않게)
  const [open, setOpen] = useState<Set<string>>(() => {
    const init = derive(data).rooms;
    const withValues = init.filter((r) => r.rows.length).map((r) => r.uid);
    return new Set(withValues.length ? withValues : [init[0]?.uid]);
  });

  const total = useMemo(
    () =>
      summarizeVolume(
        form.rooms.flatMap((r) => r.rows),
        { buckets, unit },
      ),
    [form, buckets, unit],
  );

  const toggle = (uid: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(uid)) n.delete(uid);
      else n.add(uid);
      return n;
    });
  const setRooms = (fn: (rooms: RoomForm[]) => RoomForm[]) =>
    setForm((f) => ({ ...f, rooms: fn(f.rooms) }));
  const patchRoom = (roomUid: string, fn: (r: RoomForm) => RoomForm) =>
    setRooms((rooms) => rooms.map((r) => (r.uid === roomUid ? fn(r) : r)));
  const patchRow = (roomUid: string, rowUid: string, patch: Partial<ItemRow>) =>
    patchRoom(roomUid, (r) => ({
      ...r,
      rows: r.rows.map((row) => (row.uid === rowUid ? { ...row, ...patch } : row)),
    }));

  /** 물품 이름 — 사전에 있는 이름이면 그 물품으로 연결한다(CBM은 채우지 않음) */
  const renameRow = (roomUid: string, row: ItemRow, name: string) => {
    const def = itemByName.get(name.trim());
    patchRow(roomUid, row.uid, {
      itemName: name,
      cbmItemId: def?.id ?? null,
      itemNameEng: def?.nameEng ?? '',
    });
  };

  /** 물품 한 줄 추가 — 추천 물품이면 이름이 채워진 채로, 아니면 빈 줄 */
  const addRow = (roomUid: string, def?: MoveItemDef) =>
    patchRoom(roomUid, (r) => ({
      ...r,
      rows: [
        ...r.rows,
        {
          uid: newUid(roomUid),
          cbmItemId: def?.id ?? null,
          itemName: def?.name ?? '',
          itemNameEng: def?.nameEng ?? '',
          cbm: '',
          qty: '1',
          handling: firstHandling,
          memo: '',
        },
      ],
    }));
  const removeRow = (roomUid: string, rowUid: string) =>
    patchRoom(roomUid, (r) => ({ ...r, rows: r.rows.filter((x) => x.uid !== rowUid) }));

  /** 방 추가 — 방 종류를 고르면 그 이름(겹치면 번호), 아니면 적은 이름으로 */
  const addRoom = (roomKey: string | null, base: string) => {
    const name = base.trim();
    if (!name) return;
    const uid = newUid('room');
    setRooms((rooms) => [
      ...rooms,
      { uid, roomKey, name: roomKey ? nextRoomName(name, rooms) : name, rows: [] },
    ]);
    setOpen((s) => new Set(s).add(uid));
    if (roomPicker) added.current = uid;
  };
  const removeRoom = (roomUid: string) =>
    setRooms((rooms) => rooms.filter((r) => r.uid !== roomUid));

  // 물품·방 이름이 비어 있으면 저장하지 않는다
  const unnamedItem = form.rooms.some((r) => r.rows.some((row) => !row.itemName.trim()));
  const unnamedRoom = form.rooms.some((r) => !r.name.trim());
  const canSave = !unnamedItem && !unnamedRoom;

  const save = async (quiet = false): Promise<boolean> => {
    if (unnamedItem || unnamedRoom) {
      toast({ type: 'warning', title: t(unnamedRoom ? 'est.roomNameReq' : 'est.itemNameReq') });
      return false;
    }
    setSaving(true);
    try {
      const n = (v: string) => (v === '' ? undefined : toNum(v));
      const next = await api<EstimateDetailData>(`/estimates/${data.id}/items`, {
        method: 'PUT',
        body: JSON.stringify({
          volumeUnit: unit,
          ...(isTon ? { totalTon: toNum(form.totalTon) } : {}),
          rooms: form.rooms.map((r, i) => ({
            roomKey: r.roomKey ?? undefined,
            name: r.name.trim(),
            sortOrder: i,
            lines: r.rows.map((row) => ({
              cbmItemId: row.cbmItemId ?? undefined,
              itemName: row.itemName.trim(),
              itemNameEng: row.itemNameEng || undefined,
              ...(isTon
                ? { qty: Math.max(1, Math.round(toNum(row.qty) || 1)) }
                : { cbm: n(row.cbm) }),
              handling: row.handling,
              memo: row.memo.trim() || undefined,
            })),
          })),
        }),
      });
      // 저장하면 방 번호표(uid)가 새로 매겨진다 — 펼쳐 둔 방은 펼친 채로
      const fresh = derive(next).rooms;
      if (fresh.length === form.rooms.length)
        setOpen((s) => {
          const n = new Set(s);
          form.rooms.forEach((r, i) => s.has(r.uid) && n.add(fresh[i].uid));
          return n;
        });
      accept(next);
      onSaved(next);
      if (!quiet) toast({ type: 'success', title: t('est.itemsSaved') });
      return true;
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('est.saveFailed') });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 직접 입력한 물품 이름에서 사전 물품을 고를 수 있게 */}
      <datalist id={`move-items-${data.id}`}>
        {catalog.items.map((i) => (
          <option key={i.id} value={i.name} />
        ))}
      </datalist>

      <div className={styles.panel}>
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} style={{ marginBottom: 0 }}>
            {t('est.total')} <span className={styles.sub}>/Total Amount</span>
          </h3>
          {!unitPref && (
            <SegmentedControl
              value={unit}
              onChange={(v) => setForm((f) => ({ ...f, unit: v as VolumeUnit }))}
              options={[
                { value: 'CBM', label: t('est.unit.CBM') },
                { value: 'TON', label: t('est.unit.TON') },
              ]}
              size="sm"
              disabled={!canEdit}
            />
          )}
        </div>
        <div className={styles.volGrid}>
          {(
            [
              [t('est.vol.moving'), total.moving],
              [t('est.vol.transit'), total.transit],
              [t('est.vol.discard'), total.discard],
              [t('est.vol.total'), total.total],
            ] as const
          ).map(([label, v], i) =>
            i === 3 && isTon ? (
              // 톤 견적 — 물품 수량을 보고 전체 톤을 여기에 한 번 적는다
              <div key={label} className={[styles.volCard, styles.volTotal].join(' ')}>
                <div className={styles.infoLabel}>{t('est.tonTotal')}</div>
                <UnitField
                  value={form.totalTon}
                  unit={VOLUME_UNIT_LABEL.TON}
                  ariaLabel={t('est.tonTotal')}
                  pad={{ kind: 'decimal', presets: [1, 2.5, 3.5, 5, 7.5, 11] }}
                  disabled={!canEdit}
                  onChange={(v) => setForm((f) => ({ ...f, totalTon: v }))}
                />
              </div>
            ) : (
              <div
                key={label}
                className={[styles.volCard, i === 3 ? styles.volTotal : ''].join(' ')}
              >
                <div className={styles.infoLabel}>{label}</div>
                <div className={styles.volValue}>
                  {v} <span className={styles.unit}>{unitText}</span>
                </div>
              </div>
            ),
          )}
        </div>
      </div>

      {form.rooms.map((room, ri) => {
        const isOpen = open.has(room.uid);
        const look = roomLook(room.roomKey);
        const roomTotal = summarizeVolume(room.rows, { buckets, unit }).total;
        const count = room.rows.length;
        const def = room.roomKey ? roomDefByCode.get(room.roomKey) : undefined;
        const have = new Set(room.rows.map((r) => r.cbmItemId).filter(Boolean));
        const suggest = (def?.itemIds ?? [])
          .filter((id) => !have.has(id))
          .map((id) => itemById.get(id))
          .filter((it): it is MoveItemDef => !!it);
        return (
          <section
            key={room.uid}
            className={styles.room}
            ref={(el) => {
              if (!el || added.current !== room.uid) return;
              added.current = null;
              el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }}
          >
            <button
              type="button"
              className={styles.roomHead}
              onClick={() => toggle(room.uid)}
              aria-expanded={isOpen}
            >
              {roomPicker ? (
                <span className={styles.roomNo} style={{ color: look.color }}>
                  <look.icon size={18} aria-hidden />
                </span>
              ) : (
                <span className={styles.roomNo}>{ri + 1}</span>
              )}
              <span style={{ minWidth: 0 }}>
                <div className={styles.roomName}>{room.name || t('est.roomName')}</div>
              </span>
              <span className={[styles.cbmPill, count ? styles.cbmPillOn : ''].join(' ')}>
                {count ? t('est.countDot', { v0: count }) : ''}
                {roomTotal} {unitText}
              </span>
              {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {isOpen && (
              <>
                {canEdit && (
                  <div className={styles.roomTools}>
                    <input
                      className={styles.textInput}
                      style={{ maxWidth: 240 }}
                      value={room.name}
                      placeholder={t('est.roomName')}
                      aria-label={t('est.roomName')}
                      onChange={(e) => patchRoom(room.uid, (r) => ({ ...r, name: e.target.value }))}
                    />
                    <Button variant="ghost" size="sm" onClick={() => removeRoom(room.uid)}>
                      <Trash2 size={14} /> {t('est.roomDelete')}
                    </Button>
                  </div>
                )}
                {count > 0 ? (
                  <div className={[styles.itemGrid, styles.itemHeadRow].join(' ')}>
                    <span>{t('est.item')}</span>
                    <span>{t('est.memo')}</span>
                    <span style={{ textAlign: 'right' }}>
                      {isTon ? t('est.qty') : t('est.volume')}
                    </span>
                    <span>{t('est.handling')}</span>
                    <span />
                  </div>
                ) : (
                  <div className={styles.roomEmpty}>{t('est.roomEmpty')}</div>
                )}
                {room.rows.map((row) => (
                  <div
                    key={row.uid}
                    className={[styles.itemGrid, styles.itemRow, styles.itemRowFilled].join(' ')}
                  >
                    <input
                      className={styles.textInput}
                      value={row.itemName}
                      list={`move-items-${data.id}`}
                      placeholder={t('est.itemPh')}
                      aria-label={t('est.itemName')}
                      disabled={!canEdit}
                      onChange={(e) => renameRow(room.uid, row, e.target.value)}
                    />
                    <input
                      className={styles.textInput}
                      value={row.memo}
                      placeholder={t('est.memo')}
                      aria-label={t('est.memoOf', { v0: row.itemName || t('est.item') })}
                      disabled={!canEdit}
                      onChange={(e) => patchRow(room.uid, row.uid, { memo: e.target.value })}
                    />
                    <UnitField
                      value={row[valueKey]}
                      unit={unitText}
                      ariaLabel={`${row.itemName || t('est.item')} ${isTon ? t('est.qty') : t('est.v')}`}
                      placeholder={isTon ? '1' : '0'}
                      // 옛 앱과 같은 바로 고르기 — 수량(톤 견적)은 1~5개, 부피는 0.5~3 CBM
                      pad={
                        isTon
                          ? { kind: 'int', presets: [1, 2, 3, 4, 5] }
                          : { kind: 'decimal', presets: [0.5, 1, 1.5, 2, 3] }
                      }
                      disabled={!canEdit}
                      onChange={(v) => patchRow(room.uid, row.uid, { [valueKey]: v })}
                    />
                    <Select
                      value={row.handling}
                      onValueChange={(v) => patchRow(room.uid, row.uid, { handling: v })}
                      options={handlingOptions}
                      disabled={!canEdit}
                    />
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={t('est.itemDelete')}
                      disabled={!canEdit}
                      onClick={() => removeRow(room.uid, row.uid)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {canEdit && (
                  <div className={styles.roomFoot}>
                    {suggest.length > 0 && (
                      <div className={styles.suggest}>
                        <span className={styles.suggestLabel}>{t('est.roomSuggest')}</span>
                        {suggest.map((it) => (
                          <button
                            key={it.id}
                            type="button"
                            className={styles.chip}
                            onClick={() => addRow(room.uid, it)}
                          >
                            <Plus size={13} /> {it.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <Button variant="outline" size="sm" onClick={() => addRow(room.uid)}>
                        <Plus size={14} /> {t('est.itemAdd')}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}

      {canEdit && roomPicker && (
        <>
          <button type="button" className={styles.roomAddBtn} onClick={() => setPicking(true)}>
            <Plus size={20} aria-hidden /> {t('est.roomAdd')}
          </button>
          {picking &&
            roomPicker({
              rooms: catalog.rooms,
              onPick: (code, name) => {
                addRoom(code, name);
                setPicking(false);
              },
              onClose: () => setPicking(false),
            })}
        </>
      )}
      {canEdit && !roomPicker && (
        <div className={styles.roomAdd}>
          <div className={styles.suggest}>
            <span className={styles.suggestLabel}>{t('est.roomQuick')}</span>
            {catalog.rooms.map((r) => (
              <button
                key={r.code}
                type="button"
                className={styles.chip}
                onClick={() => addRoom(r.code, r.name)}
              >
                <Plus size={13} /> {r.name}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className={styles.textInput}
              style={{ flex: 1, maxWidth: 320 }}
              value={newRoomName}
              placeholder={t('est.roomPh')}
              aria-label={t('est.roomNew')}
              onChange={(e) => setNewRoomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                addRoom(null, newRoomName);
                setNewRoomName('');
              }}
            />
            <Button
              variant="outline"
              onClick={() => {
                addRoom(null, newRoomName);
                setNewRoomName('');
              }}
              disabled={!newRoomName.trim()}
            >
              <Plus size={14} /> {t('est.roomAdd')}
            </Button>
          </div>
        </div>
      )}

      <SaveBar
        step="items"
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        canSave={canSave}
        onSave={save}
        onReset={reset}
        hint={isTon ? t('est.itemsHintTon') : t('est.itemsHint')}
      />
    </div>
  );
}
