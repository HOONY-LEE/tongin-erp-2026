import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useMemo, useState, useRef } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { summarizeVolume, type VolumeUnit } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { ConfirmModal, SegmentedControl, Select, useToast } from '../ui';
import { MinusButton, SaveBar, UnitField } from './parts';
import { roomLook } from './moveIcons';
import { itemPad, ItemSheet, RoomSheet, type ItemDraft } from './PickSheet';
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
}: TabProps & {
  /** 앱 설정에서 고른 단위 — 주면 이 화면에 CBM·톤 고르기를 띄우지 않는다(통인 FIELD) */
  unitPref?: VolumeUnit;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useTabForm(data, derive, onDirtyChange);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  /** 지울지 묻고 있는 방 */
  const [removing, setRemoving] = useState<RoomForm | null>(null);
  /** 물품 추가 창을 연 방 — 창을 연 채 저장되면 새 번호표도 같이 담아 창이 닫히지 않게 */
  const [itemRoom, setItemRoom] = useState<string[]>([]);
  /** 방금 넣은 방 — 화면 가운데로 데려온다 */
  const added = useRef<string | null>(null);
  const catalog = data.moveCatalog;
  const itemByName = useMemo(() => new Map(catalog.items.map((i) => [i.name, i])), [catalog]);
  const roomDefByCode = useMemo(() => new Map(catalog.rooms.map((r) => [r.code, r])), [catalog]);
  const buckets = useMemo(
    () => Object.fromEntries(catalog.handlings.map((h) => [h.code, h.bucket])),
    [catalog],
  );
  const handlingOptions = catalog.handlings.map((h) => ({
    value: h.code,
    label: h.isActive ? h.name : t('est.inactive', { v0: h.name }),
  }));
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

  /** 창에서 적은 내용 → 줄. 사전에 있는 물품이면 이어 붙이고, 아니면 적은 이름 그대로 */
  const fromDraft = (d: ItemDraft) => {
    const def = itemByName.get(d.itemName);
    return {
      cbmItemId: def?.id ?? null,
      itemName: d.itemName,
      itemNameEng: def?.nameEng ?? '',
      [valueKey]: d.value,
      handling: d.handling,
      memo: d.memo,
    };
  };
  const addRow = (roomUid: string, d: ItemDraft) =>
    patchRoom(roomUid, (r) => ({
      ...r,
      rows: [...r.rows, { cbm: '', qty: '1', ...fromDraft(d), uid: newUid(roomUid) }],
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
    added.current = uid;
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
      if (fresh.length === form.rooms.length) {
        setItemRoom((s) => [
          ...s,
          ...fresh.filter((_, i) => s.includes(form.rooms[i].uid)).map((f) => f.uid),
        ]);
        setOpen((s) => {
          const n = new Set(s);
          form.rooms.forEach((r, i) => s.has(r.uid) && n.add(fresh[i].uid));
          return n;
        });
      }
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

  const pickRoom = canEdit ? form.rooms.find((r) => itemRoom.includes(r.uid)) : undefined;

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

      {form.rooms.map((room) => {
        const isOpen = open.has(room.uid);
        const RoomIcon = roomLook(room.roomKey);
        const roomTotal = summarizeVolume(room.rows, { buckets, unit }).total;
        const count = room.rows.length;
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
              <span className={styles.roomIcon}>
                <RoomIcon size={20} aria-hidden />
              </span>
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
                    <MinusButton label={t('est.roomDelete')} onClick={() => setRemoving(room)} />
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
                      className={`${styles.textInput} ${row.memo ? '' : styles.memoEmpty}`}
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
                      pad={itemPad(isTon)}
                      disabled={!canEdit}
                      onChange={(v) => patchRow(room.uid, row.uid, { [valueKey]: v })}
                    />
                    <Select
                      value={row.handling}
                      onValueChange={(v) => patchRow(room.uid, row.uid, { handling: v })}
                      options={handlingOptions}
                      disabled={!canEdit}
                    />
                    <MinusButton
                      label={t('est.itemDelete')}
                      disabled={!canEdit}
                      onClick={() => removeRow(room.uid, row.uid)}
                    />
                  </div>
                ))}
                {canEdit && (
                  <div className={styles.roomFoot}>
                    <button
                      type="button"
                      className={[styles.roomAddBtn, styles.itemAddBtn].join(' ')}
                      onClick={() => setItemRoom([room.uid])}
                    >
                      <Plus size={18} aria-hidden /> {t('est.itemAdd')}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}

      {canEdit && (
        <button type="button" className={styles.roomAddBtn} onClick={() => setPicking(true)}>
          <Plus size={20} aria-hidden /> {t('est.roomAdd')}
        </button>
      )}
      {picking && (
        <RoomSheet
          rooms={catalog.rooms}
          onPick={(code, name) => {
            addRoom(code, name);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {pickRoom && (
        <ItemSheet
          roomName={pickRoom.name.trim() || t('est.roomName')}
          items={catalog.items}
          suggestIds={(pickRoom.roomKey && roomDefByCode.get(pickRoom.roomKey)?.itemIds) || []}
          rows={pickRoom.rows.map((row) => ({
            itemName: row.itemName,
            value: row[valueKey],
            handling: row.handling,
            memo: row.memo,
          }))}
          unitText={unitText}
          isTon={isTon}
          handlings={handlingOptions}
          onAdd={(d) => addRow(pickRoom.uid, d)}
          onChange={(at, d) => patchRow(pickRoom.uid, pickRoom.rows[at].uid, fromDraft(d))}
          onRemove={(at) => removeRow(pickRoom.uid, pickRoom.rows[at].uid)}
          onClose={() => setItemRoom([])}
        />
      )}

      <ConfirmModal
        open={!!removing}
        title={t('est.roomDelete')}
        message={t('est.roomDeleteAsk', {
          v0: removing?.name.trim() || t('est.roomName'),
          n: removing?.rows.length ?? 0,
        })}
        confirmLabel={t('est.roomDelete')}
        danger
        onConfirm={() => {
          if (removing) removeRoom(removing.uid);
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />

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
