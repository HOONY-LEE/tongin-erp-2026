import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, PencilLine, Plus, X, type LucideIcon } from 'lucide-react';
import type { MoveItemDef } from '@tongin/shared';
import { itemLook, roomLook } from './moveIcons';
import { EraseButton, InlineNumberPad, usesNumberPad, useToast } from '../ui';
import { UnitField, type PadOptions } from './parts';
import p from './PickSheet.module.css';

/** 물품 부피·수량 바로 고르기 — 수량(톤 견적)은 1~5개, 부피는 0.5~2 CBM(한 줄에 들어가게) */
export const itemPad = (isTon: boolean): PadOptions =>
  isTon
    ? { kind: 'int', presets: [1, 2, 3, 4, 5] }
    : { kind: 'decimal', presets: [0.5, 1, 1.5, 2] };

/** 고르기 창 틀 — 폰은 아래에서 올라오고, 태블릿·PC는 가운데 뜬다 */
export function Sheet({
  title,
  icon: Icon,
  onClose,
  onBack,
  footer,
  children,
}: {
  title: string;
  /** 제목 앞 그림(고른 물품) */
  icon?: LucideIcon;
  onClose: () => void;
  /** 있으면 제목 앞에 뒤로 단추 — 바깥이나 Esc를 눌러도 닫지 않고 뒤로 간다 */
  onBack?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  // 열리면 창 안으로, 닫히면 누른 단추로 초점을 돌려준다(자판은 이름 칸을 누를 때만 뜨게)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const dismiss = onBack ?? onClose;
  const onKeyDown = (e: KeyboardEvent) => {
    // 이 창 위에 뜬 숫자 계산기에서 온 키는 그쪽 일이다
    if (!box.current?.contains(e.target as Node)) return;
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
      e.stopPropagation();
      dismiss();
    }
    if (e.key !== 'Tab' || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
    const edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === edge || document.activeElement === box.current) {
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
    }
  };

  return createPortal(
    <div className={p.overlay} onClick={dismiss} onKeyDown={onKeyDown}>
      <div
        ref={box}
        tabIndex={-1}
        className={p.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={p.head}>
          {onBack && (
            <button type="button" className={p.back} onClick={onBack} aria-label={t('est.back')}>
              <ChevronLeft size={24} />
            </button>
          )}
          <h2>
            {Icon && <Icon size={24} strokeWidth={1.8} aria-hidden />}
            {title}
          </h2>
          <button type="button" className={p.close} onClick={onClose} aria-label={t('est.close')}>
            <X size={22} />
          </button>
        </div>
        <div className={p.body}>{children}</div>
        {footer && <div className={p.foot}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Tile({
  name,
  icon: Icon,
  count = 0,
  onPick,
}: {
  name: string;
  icon: LucideIcon;
  /** 이 방에 이미 넣은 개수 — 있으면 체크 */
  count?: number;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" className={p.tile} data-on={count > 0 || undefined} onClick={onPick}>
      <Icon size={24} strokeWidth={1.8} aria-hidden />
      <span className={p.tileName}>{name}</span>
      {count > 0 && (
        <span className={p.check} role="img" aria-label={t('est.pickCount', { n: count })}>
          {count > 1 ? count : <Check size={14} strokeWidth={3} aria-hidden />}
        </span>
      )}
    </button>
  );
}

/** 방 추가 — 방 종류를 누르면 바로 들어가고, 없는 방은 이름을 적어 넣는다 */
export function RoomSheet({
  rooms,
  title,
  placeholder,
  iconOf = roomLook,
  onPick,
  onClose,
}: {
  rooms: { code: string; name: string }[];
  /** 기업이전은 '공간' — 비우면 방 추가 문구 */
  title?: string;
  placeholder?: string;
  iconOf?: (code: string) => LucideIcon;
  /** code가 null이면 직접 적은 이름 */
  onPick: (code: string | null, name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const heading = title ?? t('est.roomAdd');
  return (
    <Sheet title={heading} onClose={onClose}>
      <div className={p.grid}>
        {rooms.map((r) => (
          <Tile
            key={r.code}
            name={r.name}
            icon={iconOf(r.code)}
            onPick={() => onPick(r.code, r.name)}
          />
        ))}
      </div>
      <form
        className={p.custom}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onPick(null, name);
        }}
      >
        <input
          className={p.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={placeholder ?? t('est.roomPh')}
          aria-label={title ?? t('est.roomNew')}
          maxLength={50}
        />
        <button type="submit" className={p.add} disabled={!name.trim()} aria-label={heading}>
          <Plus size={20} />
        </button>
      </form>
    </Sheet>
  );
}

/** 방(공간) 이름 바꾸기 — 이름만 바뀌고 넣은 물품·아이콘은 그대로 */
export function RenameSheet({
  title,
  name: initial,
  onSave,
  onClose,
}: {
  title: string;
  name: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  // 창이 초점을 잡은 다음에 이름 칸으로 — 바로 지우고 적을 수 있게 전체 선택
  useEffect(() => {
    const id = requestAnimationFrame(() => input.current?.select());
    return () => cancelAnimationFrame(id);
  }, []);
  const save = () => {
    if (!name.trim()) return;
    onSave(name.trim());
    onClose();
  };
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <button type="button" className={p.done} disabled={!name.trim()} onClick={save}>
          {t('est.save')}
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          ref={input}
          className={p.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={title}
          maxLength={50}
        />
      </form>
    </Sheet>
  );
}

/** 물품 적는 창의 아래 단추 — 1단계(부피·수량)는 다음, 2단계(처리방법·메모)는 추가·저장. 넣은 것을 열었으면 빼기도 */
export function ItemFoot({
  formId,
  step,
  disabled,
  onRemove,
  onErase,
}: {
  formId: string;
  step: 1 | 2;
  disabled: boolean;
  /** 이미 넣은 물품일 때만 */
  onRemove?: () => void;
  /** 소수 숫자판(부피)을 적는 중일 때만 — 숫자 한 자리 지우기 */
  onErase?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={p.actions}>
      {onErase && usesNumberPad() && <EraseButton onClick={onErase} />}
      {onRemove && (
        <button type="button" className={p.takeOut} onClick={onRemove}>
          {t('est.itemTakeOut')}
        </button>
      )}
      <button type="submit" form={formId} className={p.done} disabled={disabled}>
        {step === 1 ? t('est.itemNext') : onRemove ? t('est.save') : t('est.itemPut')}
      </button>
    </div>
  );
}

export function HandlingPick({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={p.field}>
      <span>{t('est.handling')}</span>
      <div className={p.handlings}>
        {options.map((h) => (
          <button
            key={h.value}
            type="button"
            className={p.chip}
            aria-pressed={value === h.value}
            onClick={() => onChange(h.value)}
          >
            {h.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * 부피·수량 칸 — 통인 FIELD는 창 안에 숫자판을 바로 놓고(계산기 창을 또 띄우지 않게), WORKS는 타이핑한다.
 */
export function AmountField({
  label,
  value,
  unit,
  isInt,
  onChange,
}: {
  label: string;
  value: string;
  unit: string;
  isInt: boolean;
  onChange: (v: string) => void;
}) {
  const pad = itemPad(isInt);
  if (usesNumberPad())
    return (
      <InlineNumberPad
        value={value}
        unit={unit}
        kind={isInt ? 'int' : 'decimal'}
        presets={pad.presets}
        label={label}
        onChange={onChange}
      />
    );
  return (
    <div className={p.field}>
      <span>{label}</span>
      <UnitField value={value} unit={unit} ariaLabel={label} pad={pad} onChange={onChange} />
    </div>
  );
}
/** 숫자판으로 적다 만 값('1.'·'0.')을 숫자로 */
export const cleanAmount = (v: string) => (v === '' ? '' : String(Number(v) || 0));

/** 창에서 적는 물품 한 줄 */
export interface ItemDraft {
  itemName: string;
  /** 톤 견적은 수량, 아니면 부피 */
  value: string;
  handling: string;
  memo: string;
}
/** 한 번에 보여 주는 물품 — 3개씩 7줄에서 '직접 입력' 한 칸을 뺀 수 */
const ITEM_TILES = 20;

/**
 * 물품 추가 — 물품을 누르면 부피(수량)를 적고, 다음에서 처리방법·메모를 적어 추가하면 창이 닫힌다.
 * 한 방에 같은 물품은 하나 — 이미 넣은 물품은 체크되어 있고, 누르면 적은 내용을 고치거나 뺀다.
 */
export function ItemSheet({
  roomName,
  items,
  suggestIds,
  rows,
  unitText,
  isTon,
  handlings,
  startAt = null,
  onAdd,
  onChange,
  onRemove,
  onClose,
}: {
  roomName: string;
  items: MoveItemDef[];
  suggestIds: string[];
  /** 지금 이 방에 들어 있는 물품(방 안 순서대로) */
  rows: ItemDraft[];
  unitText: string;
  isTon: boolean;
  handlings: { value: string; label: string }[];
  /** 고르기를 건너뛰고 이 줄을 바로 고친다 — 뒤로 단추 없이, 닫으면 끝 */
  startAt?: number | null;
  onAdd: (draft: ItemDraft) => void;
  /** at = 방 안에서 몇 번째 줄 */
  onChange: (at: number, draft: ItemDraft) => void;
  onRemove: (at: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  /** 적고 있는 물품 — at이 null이면 새로 넣는 것, custom이면 이름도 적는다 */
  const [edit, setEdit] = useState<{ at: number | null; custom: boolean; d: ItemDraft } | null>(
    () => {
      const d = startAt === null ? undefined : rows[startAt];
      // 직접 적은 물품은 이름도 고칠 수 있게
      return d
        ? { at: startAt, custom: !items.some((i) => i.name === d.itemName.trim()), d }
        : null;
    },
  );
  /** 1 부피(수량) → 2 처리방법·메모 */
  const [step, setStep] = useState<1 | 2>(1);
  const toast = useToast();
  const listId = useId();

  const fresh = (itemName: string): ItemDraft => ({
    itemName,
    value: isTon ? '1' : '',
    handling: handlings[0]?.value ?? 'CARRY',
    memo: '',
  });
  const sameName = (name: string) =>
    rows.flatMap((r, at) => (r.itemName.trim() === name ? [at] : []));

  // 이 방 추천 → 이미 넣은 다른 물품 → 남는 칸은 비슷한 종류의 물품으로
  const names = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const suggest = suggestIds.map((id) => byId.get(id)).filter((i): i is MoveItemDef => !!i);
    const near = (i: MoveItemDef) => suggest.filter((x) => x.category === i.category).length;
    const must = new Set([
      ...suggest.map((i) => i.name),
      ...rows.map((r) => r.itemName.trim()).filter(Boolean),
    ]);
    const rest = items.filter((i) => !must.has(i.name)).sort((a, b) => near(b) - near(a));
    return [...must, ...rest.slice(0, Math.max(0, ITEM_TILES - must.size)).map((i) => i.name)];
  }, [items, suggestIds, rows]);

  const pick = (name: string) => {
    const at = sameName(name).pop();
    setStep(1);
    setEdit(
      at === undefined
        ? { at: null, custom: false, d: fresh(name) }
        : { at, custom: false, d: rows[at] },
    );
  };

  if (!edit)
    return (
      <Sheet
        title={t('est.itemAddTo', { room: roomName })}
        onClose={onClose}
        footer={
          <button type="button" className={p.done} onClick={onClose}>
            {t('est.pickDone')}
          </button>
        }
      >
        <div className={`${p.grid} ${p.itemGrid}`}>
          {names.map((n) => (
            <Tile
              key={n}
              name={n}
              icon={itemLook(n)}
              count={sameName(n).length ? 1 : 0}
              onPick={() => pick(n)}
            />
          ))}
          <Tile
            name={t('est.itemCustom')}
            icon={PencilLine}
            onPick={() => {
              setStep(1);
              setEdit({ at: null, custom: true, d: fresh('') });
            }}
          />
        </div>
      </Sheet>
    );

  const { at, custom, d } = edit;
  // 빠르게 이어 눌러도 앞서 누른 값이 사라지지 않게 지금 값에 덧붙인다
  const set = (patch: Partial<ItemDraft>) => setEdit((e) => e && { ...e, d: { ...e.d, ...patch } });
  const back = step === 2 ? () => setStep(1) : startAt === null ? () => setEdit(null) : undefined;
  const name = d.itemName.trim();
  const submit = () => {
    if (!name) return;
    if (step === 1) {
      // 한 방에 같은 물품은 하나 — 이름을 직접 적어 겹치게 만들 때만 막는다
      if ((at === null || rows[at].itemName.trim() !== name) && sameName(name).length) {
        toast({ type: 'warning', title: t('est.itemDup', { name }) });
        return;
      }
      setStep(2);
      return;
    }
    const draft = { ...d, itemName: name, value: cleanAmount(d.value) };
    if (at === null) onAdd(draft);
    else onChange(at, draft);
    onClose();
  };

  return (
    <Sheet
      title={custom && step === 1 ? t('est.itemCustom') : name}
      icon={custom && step === 1 ? PencilLine : itemLook(name)}
      onClose={onClose}
      onBack={back}
      footer={
        <ItemFoot
          formId={`${listId}-form`}
          step={step}
          disabled={!name}
          onErase={
            step === 1 && !isTon
              ? () => setEdit((e) => e && { ...e, d: { ...e.d, value: e.d.value.slice(0, -1) } })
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
        id={`${listId}-form`}
        className={p.form}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {step === 1 ? (
          <>
            {custom && (
              <label className={p.field}>
                <span>{t('est.itemName')}</span>
                <input
                  className={p.input}
                  value={d.itemName}
                  list={listId}
                  onChange={(e) => set({ itemName: e.target.value })}
                  maxLength={100}
                />
                <datalist id={listId}>
                  {items.map((i) => (
                    <option key={i.id} value={i.name} />
                  ))}
                </datalist>
              </label>
            )}
            <AmountField
              label={isTon ? t('est.qty') : t('est.volume')}
              value={d.value}
              unit={unitText}
              isInt={isTon}
              onChange={(value) => set({ value })}
            />
          </>
        ) : (
          <>
            <HandlingPick
              value={d.handling}
              options={handlings}
              onChange={(handling) => set({ handling })}
            />
            <label className={p.field}>
              <span>{t('est.memo')}</span>
              <input
                className={p.input}
                value={d.memo}
                placeholder={t('est.itemMemoPh')}
                onChange={(e) => set({ memo: e.target.value })}
                maxLength={500}
              />
            </label>
          </>
        )}
      </form>
    </Sheet>
  );
}
