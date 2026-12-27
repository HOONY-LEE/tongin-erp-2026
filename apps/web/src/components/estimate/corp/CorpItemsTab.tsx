import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  Box,
  ChevronDown,
  ChevronUp,
  Coffee,
  Crown,
  Monitor,
  Plus,
  Presentation,
  Server,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import { ConfirmModal, Input, Select, useToast } from '../../ui';
import { MinusButton, SaveBar, UnitField } from '../parts';
import styles from '../estimate.module.css';
import { RoomSheet } from '../PickSheet';
import c from './corp.module.css';
import { CorpItemSheet, type CorpItemDraft } from './CorpItemSheet';
import { SheetPager } from './SheetPager';
import { useCorpForm } from './useCorpForm';
import { cbm, num, uid, type CorpData, type CorpTabProps } from './types';

interface ItemF extends CorpItemDraft {
  uid: string;
}
interface SpaceF {
  uid: string;
  sheetNo: number;
  spaceCode: string | null;
  name: string;
  items: ItemF[];
}
interface Form {
  sheetCount: number;
  spaces: SpaceF[];
}

const SPACE_ICON: Record<string, LucideIcon> = {
  OFFICE: Monitor,
  MEETING: Presentation,
  EXECUTIVE: Crown,
  ARCHIVE: Archive,
  STORAGE: Warehouse,
  PANTRY: Coffee,
  SERVER: Server,
};

function derive(d: CorpData): Form {
  const spaces = d.spaces.map((s) => ({
    uid: uid(),
    sheetNo: s.sheetNo,
    spaceCode: s.spaceCode,
    name: s.name,
    items: s.items.map((i) => ({
      uid: uid(),
      b2bItemId: i.b2bItemId,
      category: i.category,
      name: i.name,
      unitCbm: String(i.unitCbm),
      qty: String(i.qty),
      handling: i.handling,
    })),
  }));
  return { sheetCount: Math.max(1, ...spaces.map((s) => s.sheetNo)), spaces };
}

const spaceCbm = (s: SpaceF) => s.items.reduce((a, i) => a + num(i.unitCbm) * num(i.qty), 0);
const spaceQty = (s: SpaceF) => s.items.reduce((a, i) => a + num(i.qty), 0);

export function CorpItemsTab({
  estimateId,
  data,
  catalog,
  canEdit,
  onSaved,
  onDirtyChange,
}: CorpTabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useCorpForm(data, derive, onDirtyChange);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState(1);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [spacePick, setSpacePick] = useState(false);
  /** 지울지 묻고 있는 공간 */
  const [removing, setRemoving] = useState<SpaceF | null>(null);
  /** 물품 추가 창을 연 공간 — 창을 연 채 저장되면 새 번호표도 같이 담아 창이 닫히지 않게 */
  const [itemPickFor, setItemPickFor] = useState<string[]>([]);
  // 고객 서명 뒤에도 고칠 수 있다(금액이 아닌 값)
  const editable = canEdit;
  const cur = Math.min(sheet, form.sheetCount);
  const spaces = form.spaces.filter((s) => s.sheetNo === cur);
  const handlingName = useMemo(
    () => new Map(catalog.handlings.map((h) => [h.code, h.name])),
    [catalog.handlings],
  );

  const patchSpace = (u: string, fn: (s: SpaceF) => SpaceF) =>
    setForm((f) => ({ ...f, spaces: f.spaces.map((s) => (s.uid === u ? fn(s) : s)) }));
  const toggle = (u: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(u)) n.delete(u);
      else n.add(u);
      return n;
    });

  const addSheet = () => {
    setForm((f) => ({ ...f, sheetCount: f.sheetCount + 1 }));
    setSheet(form.sheetCount + 1);
  };
  const removeSheet = () => {
    setForm((f) => ({
      sheetCount: f.sheetCount - 1,
      spaces: f.spaces
        .filter((s) => s.sheetNo !== cur)
        .map((s) => (s.sheetNo > cur ? { ...s, sheetNo: s.sheetNo - 1 } : s)),
    }));
    setSheet(Math.max(1, cur - 1));
  };

  const addSpace = (code: string | null, name: string) => {
    const u = uid();
    setForm((f) => ({
      ...f,
      spaces: [
        ...f.spaces,
        { uid: u, sheetNo: cur, spaceCode: code, name: name.trim(), items: [] },
      ],
    }));
    setOpen((o) => new Set(o).add(u));
    setSpacePick(false);
  };

  const save = async (quiet = false): Promise<boolean> => {
    setSaving(true);
    try {
      const next = await api<CorpData>(`/estimates/${estimateId}/corp/items`, {
        method: 'PUT',
        body: JSON.stringify({
          spaces: form.spaces.map((s) => ({
            sheetNo: s.sheetNo,
            spaceCode: s.spaceCode,
            name: s.name.trim() || '-',
            items: s.items.map((i) => ({
              b2bItemId: i.b2bItemId,
              category: i.category,
              name: i.name,
              unitCbm: num(i.unitCbm),
              qty: Math.round(num(i.qty)),
              handling: i.handling,
            })),
          })),
        }),
      });
      // 저장하면 uid가 새로 매겨진다 — 펼쳐 둔 공간은 펼친 채로
      const fresh = derive(next);
      if (fresh.spaces.length === form.spaces.length) {
        setItemPickFor((o) => [
          ...o,
          ...form.spaces.flatMap((s, i) => (o.includes(s.uid) ? [fresh.spaces[i].uid] : [])),
        ]);
        setOpen((o) => {
          const n = new Set(o);
          form.spaces.forEach((s, i) => o.has(s.uid) && n.add(fresh.spaces[i].uid));
          return n;
        });
      }
      accept(next, fresh);
      onSaved(next);
      if (!quiet) toast({ type: 'success', title: t('corp.saved') });
      return true;
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('corp.saveFailed') });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const pickSpace = editable ? form.spaces.find((s) => itemPickFor.includes(s.uid)) : undefined;
  const sheetCbm = spaces.reduce((a, s) => a + spaceCbm(s), 0);
  const sheetQty = spaces.reduce((a, s) => a + spaceQty(s), 0);

  return (
    <div className={styles.panel} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <SheetPager
        title={t('corp.sheetItems')}
        count={form.sheetCount}
        value={cur}
        onChange={setSheet}
        onAdd={editable ? addSheet : undefined}
        onRemove={editable && form.sheetCount > 1 ? removeSheet : undefined}
      />

      <div className={c.stats}>
        <div className={c.stat}>
          <span>{t('corp.spaces')}</span>
          <b>{t('corp.spaceCount', { n: spaces.length })}</b>
        </div>
        <div className={c.stat}>
          <span>{t('corp.itemQty')}</span>
          <b>{t('corp.itemCount', { n: sheetQty })}</b>
        </div>
        <div className={`${c.stat} ${c.statAccent}`}>
          <span>{t('corp.totalCbm')}</span>
          <b>{cbm(sheetCbm)} CBM</b>
        </div>
      </div>

      {spaces.map((s) => {
        const Icon = (s.spaceCode && SPACE_ICON[s.spaceCode]) || Box;
        const eng = catalog.spaces.find((x) => x.code === s.spaceCode)?.nameEng;
        const isOpen = open.has(s.uid);
        return (
          <div key={s.uid} className={c.space}>
            <div className={c.spaceHead}>
              <button
                type="button"
                className={c.spaceToggle}
                onClick={() => toggle(s.uid)}
                aria-expanded={isOpen}
              >
                <span className={c.spaceIcon}>
                  <Icon size={20} />
                </span>
                <span className={c.spaceName}>
                  <b>{s.name || '-'}</b>
                  {eng && <small>/{eng}</small>}
                </span>
                <span className={`${c.pill} ${c.pillQty}`}>
                  {t('corp.itemCount', { n: spaceQty(s) })}
                </span>
                <span className={c.pill}>{cbm(spaceCbm(s))} CBM</span>
                {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
              {editable && (
                <MinusButton
                  label={t('corp.removeSpace', { name: s.name })}
                  onClick={() => setRemoving(s)}
                />
              )}
            </div>
            {isOpen && (
              <div className={c.spaceBody}>
                {editable && (
                  <label className={c.spaceRename}>
                    <span>{t('corp.spaceName')}</span>
                    <Input
                      value={s.name}
                      onChange={(e) => patchSpace(s.uid, (x) => ({ ...x, name: e.target.value }))}
                    />
                  </label>
                )}
                {s.items.length === 0 && <div className={c.empty}>{t('corp.noItems')}</div>}
                {s.items.map((i) => (
                  <div key={i.uid} className={c.itemRow}>
                    <div className={c.itemTitle}>
                      <span>
                        <span className={c.itemCat}>[{i.category}]</span> {i.name}
                      </span>
                      <small>
                        {cbm(num(i.unitCbm))} CBM × {num(i.qty)} ={' '}
                        {cbm(num(i.unitCbm) * num(i.qty))} CBM ·{' '}
                        {handlingName.get(i.handling) ?? i.handling}
                      </small>
                    </div>
                    {editable && (
                      <div className={c.itemEdit}>
                        <UnitField
                          value={i.qty}
                          unit={t('corp.ea')}
                          ariaLabel={t('corp.qty')}
                          pad={{ kind: 'int', presets: [1, 2, 3, 4, 5] }}
                          onChange={(v) =>
                            patchSpace(s.uid, (x) => ({
                              ...x,
                              items: x.items.map((y) =>
                                y.uid === i.uid ? { ...y, qty: v.replace(/\D/g, '') } : y,
                              ),
                            }))
                          }
                        />
                        <Select
                          value={i.handling}
                          aria-label={t('corp.handling')}
                          options={catalog.handlings.map((h) => ({ value: h.code, label: h.name }))}
                          onValueChange={(v) =>
                            patchSpace(s.uid, (x) => ({
                              ...x,
                              items: x.items.map((y) =>
                                y.uid === i.uid ? { ...y, handling: v } : y,
                              ),
                            }))
                          }
                        />
                        <MinusButton
                          label={t('corp.removeItem', { name: i.name })}
                          onClick={() =>
                            patchSpace(s.uid, (x) => ({
                              ...x,
                              items: x.items.filter((y) => y.uid !== i.uid),
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>
                ))}
                {editable && (
                  <button
                    type="button"
                    className={c.dashedBtn}
                    onClick={() => setItemPickFor([s.uid])}
                  >
                    <Plus size={16} /> {t('corp.addItem')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {editable && (
        <button type="button" className={c.dashedBtn} onClick={() => setSpacePick(true)}>
          <Plus size={16} /> {t('corp.addSpace')}
        </button>
      )}
      <div className={styles.sub}>{t('corp.itemsHint')}</div>

      {spacePick && (
        <RoomSheet
          title={t('corp.addSpace')}
          placeholder={t('corp.spacePh')}
          rooms={catalog.spaces}
          iconOf={(code) => SPACE_ICON[code] ?? Box}
          onPick={addSpace}
          onClose={() => setSpacePick(false)}
        />
      )}
      {pickSpace && (
        <CorpItemSheet
          spaceName={pickSpace.name}
          catalog={catalog}
          rows={pickSpace.items}
          onAdd={(d) =>
            patchSpace(pickSpace.uid, (x) => ({ ...x, items: [...x.items, { ...d, uid: uid() }] }))
          }
          onChange={(at, d) =>
            patchSpace(pickSpace.uid, (x) => ({
              ...x,
              items: x.items.map((y, i) => (i === at ? { ...d, uid: y.uid } : y)),
            }))
          }
          onRemove={(at) =>
            patchSpace(pickSpace.uid, (x) => ({ ...x, items: x.items.filter((_, i) => i !== at) }))
          }
          onClose={() => setItemPickFor([])}
        />
      )}

      <ConfirmModal
        open={!!removing}
        title={t('corp.removeSpace', { name: removing?.name ?? '' })}
        message={t('est.roomDeleteAsk', {
          v0: removing?.name.trim() || t('corp.spaceName'),
          n: removing?.items.length ?? 0,
        })}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={() => {
          if (removing)
            setForm((f) => ({ ...f, spaces: f.spaces.filter((x) => x.uid !== removing.uid) }));
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />

      <SaveBar
        step="items"
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        onSave={save}
        onReset={reset}
      />
    </div>
  );
}
