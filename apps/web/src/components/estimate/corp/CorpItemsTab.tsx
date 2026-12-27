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
  Trash2,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import { Button, Input, Modal, Select, useToast } from '../../ui';
import { SaveBar, UnitField } from '../parts';
import styles from '../estimate.module.css';
import c from './corp.module.css';
import { SheetPager } from './SheetPager';
import { useCorpForm } from './useCorpForm';
import { cbm, num, uid, type CorpCatalog, type CorpData, type CorpTabProps } from './types';

interface ItemF {
  uid: string;
  b2bItemId: string | null;
  category: string;
  name: string;
  unitCbm: string;
  qty: string;
  handling: string;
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
  const [itemPickFor, setItemPickFor] = useState<string | null>(null);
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

  const addSpace = (code: string) => {
    const def = catalog.spaces.find((s) => s.code === code);
    const u = uid();
    setForm((f) => ({
      ...f,
      spaces: [
        ...f.spaces,
        { uid: u, sheetNo: cur, spaceCode: code, name: def?.name ?? code, items: [] },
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
      if (fresh.spaces.length === form.spaces.length)
        setOpen((o) => {
          const n = new Set(o);
          form.spaces.forEach((s, i) => o.has(s.uid) && n.add(fresh.spaces[i].uid));
          return n;
        });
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
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label={t('corp.removeSpace', { name: s.name })}
                  onClick={() =>
                    setForm((f) => ({ ...f, spaces: f.spaces.filter((x) => x.uid !== s.uid) }))
                  }
                >
                  <Trash2 size={17} />
                </button>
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
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={t('corp.removeItem', { name: i.name })}
                          onClick={() =>
                            patchSpace(s.uid, (x) => ({
                              ...x,
                              items: x.items.filter((y) => y.uid !== i.uid),
                            }))
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {editable && (
                  <button
                    type="button"
                    className={c.dashedBtn}
                    onClick={() => setItemPickFor(s.uid)}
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

      <SpacePicker
        open={spacePick}
        catalog={catalog}
        onClose={() => setSpacePick(false)}
        onPick={addSpace}
      />
      <ItemPicker
        open={!!itemPickFor}
        catalog={catalog}
        onClose={() => setItemPickFor(null)}
        onAdd={(item) => {
          if (itemPickFor)
            patchSpace(itemPickFor, (x) => ({
              ...x,
              items: [...x.items, { ...item, uid: uid() }],
            }));
          setItemPickFor(null);
        }}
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

function SpacePicker({
  open,
  catalog,
  onClose,
  onPick,
}: {
  open: boolean;
  catalog: CorpCatalog;
  onClose: () => void;
  onPick: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<string | null>(null);
  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setSel(null);
          onClose();
        }
      }}
      title={t('corp.pickSpace')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('corp.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={!sel}
            onClick={() => {
              if (sel) onPick(sel);
              setSel(null);
            }}
          >
            {t('corp.add')}
          </Button>
        </>
      }
    >
      <div className={c.spaceGrid}>
        {catalog.spaces.map((s) => {
          const Icon = SPACE_ICON[s.code] ?? Box;
          return (
            <button
              key={s.code}
              type="button"
              className={c.spaceCard}
              data-on={sel === s.code || undefined}
              aria-pressed={sel === s.code}
              onClick={() => setSel(s.code)}
              onDoubleClick={() => onPick(s.code)}
            >
              <span className={c.spaceIcon}>
                <Icon size={20} />
              </span>
              {s.name}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

type NewItem = Omit<ItemF, 'uid'>;

function ItemPicker({
  open,
  catalog,
  onClose,
  onAdd,
}: {
  open: boolean;
  catalog: CorpCatalog;
  onClose: () => void;
  onAdd: (item: NewItem) => void;
}) {
  const { t } = useTranslation();
  const [cat, setCat] = useState(catalog.categories[0] ?? '');
  /** 고른 물품 id, 'custom'이면 사용자정의 */
  const [pick, setPick] = useState<string | null>(null);
  const [step, setStep] = useState<'pick' | 'detail'>('pick');
  const [name, setName] = useState('');
  const [unitCbm, setUnitCbm] = useState('');
  const [qty, setQty] = useState('1');
  const [handling, setHandling] = useState(catalog.handlings[0]?.code ?? 'CARRY');

  const close = () => {
    setPick(null);
    setStep('pick');
    setName('');
    setUnitCbm('');
    setQty('1');
    setHandling(catalog.handlings[0]?.code ?? 'CARRY');
    onClose();
  };
  const chosen = catalog.items.find((i) => i.id === pick);
  const toDetail = () => {
    if (chosen) {
      setName(chosen.name);
      setUnitCbm(String(chosen.unitCbm));
    } else {
      setName('');
      setUnitCbm('');
    }
    setStep('detail');
  };
  const custom = pick === 'custom';
  const canAdd = num(qty) > 0 && (!custom || !!name.trim());

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && close()}
      title={
        step === 'pick'
          ? t('corp.pickItem')
          : `[${cat}] ${custom ? t('corp.custom') : (chosen?.name ?? '')}`
      }
      footer={
        step === 'pick' ? (
          <>
            <Button variant="ghost" onClick={close}>
              {t('corp.cancel')}
            </Button>
            <Button variant="primary" disabled={!pick} onClick={toDetail}>
              {t('corp.next')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setStep('pick')}>
              {t('corp.prev')}
            </Button>
            <Button
              variant="primary"
              disabled={!canAdd}
              onClick={() => {
                onAdd({
                  b2bItemId: chosen?.id ?? null,
                  category: cat,
                  name: custom ? name.trim() : (chosen?.name ?? name),
                  unitCbm: unitCbm || '0',
                  qty: String(Math.round(num(qty))),
                  handling,
                });
                close();
              }}
            >
              {t('corp.add')}
            </Button>
          </>
        )
      }
    >
      {step === 'pick' ? (
        <div className={c.picker}>
          <div className={styles.suggest}>
            {catalog.categories.map((k) => (
              <button
                key={k}
                type="button"
                className={`${styles.chip} ${c.catChip}`}
                data-on={k === cat || undefined}
                onClick={() => {
                  setCat(k);
                  setPick(null);
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <div className={c.pickList} role="listbox" aria-label={t('corp.pickItem')}>
            {catalog.items
              .filter((i) => i.category === cat)
              .map((i) => (
                <button
                  key={i.id}
                  type="button"
                  role="option"
                  aria-selected={pick === i.id}
                  className={c.pickRow}
                  data-on={pick === i.id || undefined}
                  onClick={() => setPick(i.id)}
                  onDoubleClick={() => {
                    setPick(i.id);
                    setName(i.name);
                    setUnitCbm(String(i.unitCbm));
                    setStep('detail');
                  }}
                >
                  <span>{i.name}</span>
                  <small>{i.unitCbm} CBM</small>
                </button>
              ))}
            <button
              type="button"
              role="option"
              aria-selected={custom}
              className={c.pickRow}
              data-on={custom || undefined}
              onClick={() => setPick('custom')}
            >
              <span>{t('corp.custom')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={c.picker}>
          {custom && (
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t('corp.itemName')}</span>
              <Input
                autoFocus
                value={name}
                placeholder={t('corp.itemNamePh')}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          <div className={styles.row2} style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t('corp.unitCbm')}</span>
              <UnitField
                value={unitCbm}
                unit="CBM"
                ariaLabel={t('corp.unitCbm')}
                pad={{ kind: 'decimal', presets: [0.5, 1, 1.5, 2, 3] }}
                disabled={!custom}
                onChange={setUnitCbm}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t('corp.qty')}</span>
              <UnitField
                value={qty}
                unit={t('corp.ea')}
                ariaLabel={t('corp.qty')}
                pad={{ kind: 'int', presets: [1, 2, 3, 4, 5] }}
                onChange={(v) => setQty(v.replace(/\D/g, ''))}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t('corp.sumCbm')}</span>
              <UnitField
                value={cbm(num(unitCbm) * num(qty))}
                unit="CBM"
                ariaLabel={t('corp.sumCbm')}
                disabled
                onChange={() => undefined}
              />
            </label>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>{t('corp.handling')}</span>
              <Select
                value={handling}
                aria-label={t('corp.handling')}
                options={catalog.handlings.map((h) => ({ value: h.code, label: h.name }))}
                onValueChange={setHandling}
              />
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
