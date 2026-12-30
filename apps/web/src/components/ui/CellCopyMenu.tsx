import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { useToast } from '@sunghoon_lee/akron-ui';
import { copyText } from '../../lib/copyText';
import styles from './CellCopyMenu.module.css';

export interface CellCopyTarget {
  x: number;
  y: number;
  /** 칸 제목(고객명·주소 …) */
  label: string;
  text: string;
}

/** 표 칸을 오른쪽 버튼으로 눌렀을 때 — 그 칸의 내용을 복사하는 작은 메뉴 */
export function CellCopyMenu({ at, onClose }: { at: CellCopyTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const item = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });

  useLayoutEffect(() => {
    const b = box.current!;
    // 화면 끝에서는 안쪽으로
    setPos({
      left: Math.max(8, Math.min(at.x, window.innerWidth - b.offsetWidth - 8)),
      top: Math.max(8, Math.min(at.y, window.innerHeight - b.offsetHeight - 8)),
    });
    item.current?.focus({ preventScroll: true });
  }, [at]);
  useEffect(() => {
    const down = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', down, true);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);
    return () => {
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', down, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  const copy = async () => {
    const ok = await copyText(at.text);
    toast({ type: ok ? 'success' : 'error', title: t(ok ? 'ui.copied' : 'ui.copyFailed') });
    onClose();
  };
  return createPortal(
    <div
      ref={box}
      className={styles.menu}
      role="menu"
      data-floating=""
      style={pos}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button ref={item} type="button" role="menuitem" onClick={() => void copy()}>
        <Copy size={15} aria-hidden />
        <span>{at.label ? t('ui.copyCell', { v: at.label }) : t('ui.copy')}</span>
      </button>
      <p>{at.text}</p>
    </div>,
    document.body,
  );
}
