import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Search } from 'lucide-react';
import styles from './BranchPick.module.css';

/**
 * 지점 고르기 칩 — 지금 보는 지점 이름을 보여 주고, 누르면 검색해서 다른 지점으로 바꾼다.
 * (상담 콘솔 미니 달력 · 마감 캘린더)
 */
export function BranchPick({
  value,
  onChange,
  branches,
  ownOrgId,
  size = 'sm',
  placeholder,
}: {
  value: string | null;
  onChange: (id: string) => void;
  branches: { id: string; name: string }[];
  ownOrgId?: string;
  size?: 'sm' | 'lg';
  /** 아직 안 골랐을 때 글자(기본: 다른 지점 달력 보기) */
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const name = branches.find((b) => b.id === value)?.name ?? placeholder ?? t('cc.pickBranch');

  // 바깥을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const found = branches.filter((b) => !q.trim() || b.name.includes(q.trim()));
  return (
    <div className={`${styles.wrap} ${styles[size]}`} ref={ref}>
      <button
        type="button"
        className={styles.chip}
        title={placeholder ?? t('cc.pickBranch')}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{name}</span>
        <ChevronDown size={size === 'lg' ? 16 : 13} />
      </button>
      {open && (
        <div className={styles.pop} role="listbox">
          <label className={styles.search}>
            <Search size={14} />
            <input
              autoFocus
              value={q}
              placeholder={t('terr.calPick')}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <div className={styles.list}>
            {found.map((b) => (
              <button
                key={b.id}
                type="button"
                role="option"
                aria-selected={value === b.id}
                onClick={() => {
                  onChange(b.id);
                  setOpen(false);
                  setQ('');
                }}
              >
                <span>{b.name}</span>
                {b.id === ownOrgId && <small>{t('cc.myBranch')}</small>}
                {value === b.id && <Check size={14} />}
              </button>
            ))}
            {!found.length && <p>{t('ui.noMatch')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
