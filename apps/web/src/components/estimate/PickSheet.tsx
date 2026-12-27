import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Minus, Plus, Search, X, type LucideIcon } from 'lucide-react';
import type { MoveItemDef } from '@tongin/shared';
import { itemLook, roomLook } from './moveIcons';
import p from './PickSheet.module.css';

/** 고르기 창 틀 — 폰은 아래에서 올라오고, 태블릿·PC는 가운데 뜬다 */
function Sheet({
  title,
  onClose,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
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

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
      e.stopPropagation();
      onClose();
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
    <div className={p.overlay} onClick={onClose} onKeyDown={onKeyDown}>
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
          <h2>{title}</h2>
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

function Tile({
  name,
  look: { icon: Icon, color },
  count = 0,
  onPick,
  onUndo,
}: {
  name: string;
  look: { icon: LucideIcon; color: string };
  /** 이 방에 이미 넣은 개수 */
  count?: number;
  onPick: () => void;
  /** 방금 누른 것을 하나 뺀다 */
  onUndo?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={p.tileBox}>
      <button type="button" className={p.tile} data-on={count > 0 || undefined} onClick={onPick}>
        <span className={p.icon} style={{ color }}>
          <Icon size={26} aria-hidden />
        </span>
        {name}
      </button>
      {count > 0 && (
        <span className={p.count} aria-label={t('est.pickCount', { n: count })}>
          {count}
        </span>
      )}
      {onUndo && (
        <button
          type="button"
          className={p.undo}
          onClick={onUndo}
          aria-label={t('est.pickUndo', { name })}
        >
          <Minus size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}

/** 방 추가 — 방 종류를 누르면 바로 들어가고, 없는 방은 이름을 적어 넣는다 */
export function RoomSheet({
  rooms,
  onPick,
  onClose,
}: {
  rooms: { code: string; name: string }[];
  /** code가 null이면 직접 적은 이름 */
  onPick: (code: string | null, name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  return (
    <Sheet title={t('est.roomAdd')} onClose={onClose}>
      <div className={p.grid}>
        {rooms.map((r) => (
          <Tile
            key={r.code}
            name={r.name}
            look={roomLook(r.code)}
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
          placeholder={t('est.roomPh')}
          aria-label={t('est.roomNew')}
          maxLength={50}
        />
        <button
          type="submit"
          className={p.add}
          disabled={!name.trim()}
          aria-label={t('est.roomAdd')}
        >
          <Plus size={20} />
        </button>
      </form>
    </Sheet>
  );
}

/**
 * 물품 추가 — 이 방에 자주 있는 물품이 먼저, 그 아래 나머지 물품. 여러 개를 이어서 누르고 완료로 닫는다.
 * 같은 물품을 또 누르면 한 줄 더 들어간다(침대 2개처럼). 목록에 없으면 찾기 칸에 적은 이름 그대로 넣는다.
 */
export function ItemSheet({
  roomName,
  items,
  suggestIds,
  rows,
  onAdd,
  onRemove,
  onClose,
}: {
  roomName: string;
  items: MoveItemDef[];
  suggestIds: string[];
  /** 지금 이 방에 들어 있는 물품 */
  rows: { uid: string; itemName: string }[];
  /** 한 줄 넣고 그 줄 번호표를 돌려준다 */
  onAdd: (item: MoveItemDef | string) => string;
  onRemove: (uid: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  /** 이 창에서 넣은 줄 — 잘못 누른 것을 뺄 때 쓴다(그사이 저장돼 번호표가 바뀐 줄은 화면에서 지운다) */
  const [added, setAdded] = useState<{ uid: string; name: string }[]>([]);
  const add = (item: MoveItemDef | string) => {
    const uid = onAdd(item);
    setAdded((a) => [...a, { uid, name: typeof item === 'string' ? item : item.name }]);
  };
  const undo = (uid: string) => {
    onRemove(uid);
    setAdded((a) => a.filter((x) => x.uid !== uid));
  };

  const tile = (name: string, pick: () => void) => {
    const last = added.filter((a) => a.name === name && rows.some((r) => r.uid === a.uid)).pop();
    return (
      <Tile
        key={name}
        name={name}
        look={itemLook(name)}
        count={rows.filter((r) => r.itemName.trim() === name).length}
        onPick={pick}
        onUndo={last && (() => undo(last.uid))}
      />
    );
  };
  const grid = (list: MoveItemDef[]) => (
    <div className={p.grid}>{list.map((it) => tile(it.name, () => add(it)))}</div>
  );

  const word = q.trim();
  const key = word.replace(/\s/g, '').toLowerCase();
  const found = items.filter((i) =>
    `${i.name}${i.nameEng ?? ''}`.replace(/\s/g, '').toLowerCase().includes(key),
  );
  const exact = items.find((i) => i.name === word);
  const suggest = suggestIds
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is MoveItemDef => !!i);
  const rest = items.filter((i) => !suggestIds.includes(i.id));

  return (
    <Sheet
      title={t('est.itemAddTo', { room: roomName })}
      onClose={onClose}
      footer={
        <button type="button" className={p.done} onClick={onClose}>
          {added.length ? t('est.pickDoneN', { n: added.length }) : t('est.pickDone')}
        </button>
      }
    >
      <form
        className={p.search}
        onSubmit={(e) => {
          e.preventDefault();
          if (!word) return;
          add(exact ?? (found.length === 1 ? found[0] : word));
          setQ('');
        }}
      >
        <Search size={18} aria-hidden />
        <input
          className={p.input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('est.itemSearch')}
          aria-label={t('est.itemSearch')}
          maxLength={100}
          enterKeyHint="done"
        />
      </form>
      {word ? (
        <>
          {found.length > 0 && grid(found)}
          {!exact && (
            <button
              type="button"
              className={p.direct}
              onClick={() => {
                add(word);
                setQ('');
              }}
            >
              <Plus size={18} aria-hidden /> {t('est.itemDirect', { name: word })}
            </button>
          )}
        </>
      ) : (
        <>
          {suggest.length > 0 && (
            <>
              <h3 className={p.group}>{t('est.roomSuggest')}</h3>
              {grid(suggest)}
            </>
          )}
          {rest.length > 0 && (
            <>
              {suggest.length > 0 && <h3 className={p.group}>{t('est.itemOthers')}</h3>}
              {grid(rest)}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
