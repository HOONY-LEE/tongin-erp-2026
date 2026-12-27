import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { roomLook } from '@web/components/estimate/roomIcons';
import { Input } from './ui';
import s from './planner.module.css';

/** 방 추가 — 아래에서 올라오는 창. 방 종류를 누르면 바로 들어가고, 없는 방은 이름을 적어 넣는다 */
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
  const sheet = useRef<HTMLDivElement>(null);
  // 열리면 창 안으로 초점 — Esc로 닫히고, 자판은 이름 칸을 누를 때만 뜨게
  useEffect(() => sheet.current?.focus({ preventScroll: true }), []);

  return (
    <div
      className={s.overlay}
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && !e.nativeEvent.isComposing && onClose()}
    >
      <div
        ref={sheet}
        tabIndex={-1}
        className={`${s.sheet} ${s.roomSheet}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('est.roomAdd')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>{t('est.roomAdd')}</h2>
          <button
            type="button"
            className={s.iconBtn}
            onClick={onClose}
            aria-label={t('plan.close')}
          >
            <X size={22} />
          </button>
        </div>
        <div className={s.roomGrid}>
          {rooms.map((r) => {
            const { icon: Icon, color } = roomLook(r.code);
            return (
              <button
                key={r.code}
                type="button"
                className={s.roomCard}
                onClick={() => onPick(r.code, r.name)}
              >
                <span className={s.roomCardIcon} style={{ color }}>
                  <Icon size={26} aria-hidden />
                </span>
                {r.name}
              </button>
            );
          })}
        </div>
        <form
          className={s.roomCustom}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onPick(null, name);
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('est.roomPh')}
            aria-label={t('est.roomNew')}
            maxLength={50}
          />
          <button
            type="submit"
            className={`${s.btn} ${s.btnPrimary}`}
            disabled={!name.trim()}
            aria-label={t('est.roomAdd')}
          >
            <Plus size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}
