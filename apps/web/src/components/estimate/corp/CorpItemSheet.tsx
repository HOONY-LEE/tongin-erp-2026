import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PencilLine } from 'lucide-react';
import { corpItemLook } from '../moveIcons';
import { usesNumberPad, useToast } from '../../ui';
import { AmountField, cleanAmount, HandlingPick, ItemFoot, Sheet, Tile } from '../PickSheet';
import p from '../PickSheet.module.css';
import { cbm, num, type CorpCatalog } from './types';

/** 공간 안 물품 한 줄(번호표 없이) */
export interface CorpItemDraft {
  /** 상품관리 물품이 아니면(직접 입력) null */
  b2bItemId: string | null;
  category: string;
  name: string;
  unitCbm: string;
  qty: string;
  handling: string;
}

/**
 * 기업이전 물품 추가 — 가정이사와 같은 방식. 분류를 누르면 그 물품만 보이고, 물품을 누르면
 * 수량 → 다음 → 처리방법 순서로 적는다. 한 공간에 같은 물품은 한 줄(개수는 수량으로) — 이미 넣은 물품은
 * 체크(2개 이상이면 수량)되어 있고 누르면 고친다.
 */
export function CorpItemSheet({
  spaceName,
  catalog,
  rows,
  startAt = null,
  onAdd,
  onChange,
  onRemove,
  onClose,
}: {
  spaceName: string;
  catalog: CorpCatalog;
  /** 지금 이 공간에 들어 있는 물품(순서대로) */
  rows: CorpItemDraft[];
  /** 고르기를 건너뛰고 이 줄을 바로 고친다 */
  startAt?: number | null;
  onAdd: (draft: CorpItemDraft) => void;
  /** at = 공간 안에서 몇 번째 줄 */
  onChange: (at: number, draft: CorpItemDraft) => void;
  onRemove: (at: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [cat, setCat] = useState(
    (startAt !== null && rows[startAt]?.category) || (catalog.categories[0] ?? ''),
  );
  /** 적고 있는 물품 — at이 null이면 새로 넣는 것 */
  const [edit, setEdit] = useState<{ at: number | null; d: CorpItemDraft } | null>(
    startAt !== null && rows[startAt] ? { at: startAt, d: rows[startAt] } : null,
  );
  /** 직접 입력에서 숫자판으로 적는 칸 */
  const [field, setField] = useState<'unitCbm' | 'qty'>('unitCbm');
  /** 1 수량 → 2 처리방법 */
  const [step, setStep] = useState<1 | 2>(1);
  const pad = usesNumberPad();
  const toast = useToast();
  const formId = useId();

  const inCat = (k: string) => rows.filter((r) => r.category === k).length;
  const same = (name: string) =>
    rows.flatMap((r, at) => (r.category === cat && r.name === name ? [at] : []));
  const defs = catalog.items.filter((i) => i.category === cat);
  const fresh = (name: string): CorpItemDraft => {
    const def = defs.find((i) => i.name === name);
    return {
      b2bItemId: def?.id ?? null,
      category: cat,
      name,
      unitCbm: def ? String(def.unitCbm) : '',
      qty: '1',
      handling: catalog.handlings[0]?.code ?? 'CARRY',
    };
  };

  if (!edit) {
    const names = new Set([
      ...defs.map((i) => i.name),
      ...rows.filter((r) => r.category === cat).map((r) => r.name),
    ]);
    return (
      <Sheet
        title={t('est.itemAddTo', { room: spaceName })}
        onClose={onClose}
        footer={
          <button type="button" className={p.done} onClick={onClose}>
            {t('est.pickDone')}
          </button>
        }
      >
        <div className={p.cats}>
          {catalog.categories.map((k) => (
            <button
              key={k}
              type="button"
              className={`${p.chip} ${p.cat}`}
              aria-pressed={k === cat}
              onClick={() => setCat(k)}
            >
              {k}
              {inCat(k) > 0 && <span className={p.catCount}>{inCat(k)}</span>}
            </button>
          ))}
        </div>
        <div className={`${p.grid} ${p.itemGrid} ${p.catGrid}`}>
          {[...names].map((n) => (
            <Tile
              key={n}
              name={n}
              icon={corpItemLook(cat, n)}
              // 넣었으면 수량이 0이어도 체크는 보이게
              count={same(n).reduce((a, at) => a + Math.max(1, num(rows[at].qty)), 0)}
              onPick={() => {
                const at = same(n).pop() ?? null;
                setStep(1);
                setEdit({ at, d: at === null ? fresh(n) : rows[at] });
              }}
            />
          ))}
          <Tile
            name={t('est.itemCustom')}
            icon={PencilLine}
            onPick={() => {
              setStep(1);
              setEdit({ at: null, d: fresh('') });
            }}
          />
        </div>
      </Sheet>
    );
  }

  const { at, d } = edit;
  const set = (patch: Partial<CorpItemDraft>) =>
    setEdit((e) => e && { ...e, d: { ...e.d, ...patch } });
  const back = step === 2 ? () => setStep(1) : startAt === null ? () => setEdit(null) : undefined;
  const custom = d.b2bItemId === null;
  const name = d.name.trim();
  const canPut = !!name && num(d.qty) > 0;

  return (
    <Sheet
      title={custom && step === 1 ? t('est.itemCustom') : `${d.category} · ${name}`}
      icon={custom && step === 1 ? PencilLine : corpItemLook(d.category, name)}
      onClose={onClose}
      onBack={back}
      footer={
        <ItemFoot
          formId={formId}
          step={step}
          disabled={!canPut}
          onErase={
            step === 1 && custom && field === 'unitCbm'
              ? () =>
                  setEdit((e) => e && { ...e, d: { ...e.d, unitCbm: e.d.unitCbm.slice(0, -1) } })
              : undefined
          }
          onRemove={
            at === null
              ? undefined
              : () => {
                  onRemove(at);
                  onClose();
                }
          }
        />
      }
    >
      <form
        id={formId}
        className={p.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!canPut) return;
          if (step === 1) {
            // 한 공간에 같은 물품은 한 줄 — 직접 적은 이름이 겹칠 때만 막는다
            if ((at === null || rows[at].name.trim() !== name) && same(name).length) {
              toast({ type: 'warning', title: t('est.itemDup', { name }) });
              return;
            }
            setStep(2);
            return;
          }
          const draft = {
            ...d,
            name,
            unitCbm: cleanAmount(d.unitCbm) || '0',
            qty: cleanAmount(d.qty),
          };
          if (at === null) onAdd(draft);
          else onChange(at, draft);
          onClose();
        }}
      >
        {step === 1 ? (
          <>
            {custom && (
              <>
                <label className={p.field}>
                  {!pad && <span>{t('corp.itemName')}</span>}
                  <input
                    className={p.input}
                    value={d.name}
                    placeholder={t('corp.itemNamePh')}
                    aria-label={t('corp.itemName')}
                    onChange={(e) => set({ name: e.target.value })}
                    maxLength={100}
                  />
                </label>
                {/* 숫자판은 하나 — 부피와 수량 중 고른 것을 적는다 */}
                {pad && (
                  <div className={p.pair}>
                    {(['unitCbm', 'qty'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={p.chip}
                        aria-pressed={field === k}
                        onClick={() => setField(k)}
                      >
                        {k === 'qty'
                          ? `${t('corp.qty')} ${d.qty || 0}${t('corp.ea')}`
                          : `${t('corp.unitCbm')} ${d.unitCbm || 0} CBM`}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {custom && (!pad || field === 'unitCbm') && (
              <AmountField
                key="cbm"
                label={t('corp.unitCbm')}
                value={d.unitCbm}
                unit="CBM"
                isInt={false}
                onChange={(unitCbm) => set({ unitCbm })}
              />
            )}
            {(!custom || !pad || field === 'qty') && (
              <AmountField
                key="qty"
                label={t('corp.qty')}
                value={d.qty}
                unit={t('corp.ea')}
                isInt
                onChange={(v) => set({ qty: v.replace(/\D/g, '') })}
              />
            )}
            {!(custom && pad) && (
              <small className={p.calc}>
                {cbm(num(d.unitCbm))} CBM × {num(d.qty)} ={' '}
                <b>{cbm(num(d.unitCbm) * num(d.qty))} CBM</b>
              </small>
            )}
          </>
        ) : (
          <HandlingPick
            value={d.handling}
            options={catalog.handlings.map((h) => ({ value: h.code, label: h.name }))}
            onChange={(handling) => set({ handling })}
          />
        )}
      </form>
    </Sheet>
  );
}
