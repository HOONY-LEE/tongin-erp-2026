import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Search } from 'lucide-react';
import { Checkbox } from '@sunghoon_lee/akron-ui';
import type { FilterOption } from './FilterButton';
import styles from './FilterButton.module.css';

/** 한 번에 그리는 줄 수 — 넘으면 검색해서 찾게 한다 */
const MAX_ROWS = 200;

/**
 * 여러 개 고르기 드롭다운 — 누르면 아래로 펼쳐지고, 검색해서 체크박스로 고른다(직원·지점·지역처럼 많을 때).
 * 필터 창 안에서 제자리로 펼쳐진다(창 밖으로 뜨지 않아 스크롤해도 어긋나지 않는다).
 */
export function CheckDropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: FilterOption[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  /** 펼칠 때 이미 고른 것을 위로 — 체크하는 동안에는 줄이 움직이지 않게 그때 값으로 */
  const [top, setTop] = useState<string[]>([]);
  const k = find.trim().toLowerCase();
  const rows = useMemo(() => {
    const hit = options.filter(
      (o) => !k || `${String(o.label)} ${o.hint ?? ''}`.toLowerCase().includes(k),
    );
    return [
      ...hit.filter((o) => top.includes(o.value)),
      ...hit.filter((o) => !top.includes(o.value)),
    ];
  }, [options, k, top]);
  const names = value.map((v) => options.find((o) => o.value === v)?.label ?? v);
  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <div className={`${styles.drop} ${open ? styles.dropOpen : ''}`}>
      <button
        type="button"
        className={styles.dropBtn}
        aria-expanded={open}
        aria-label={label}
        onClick={() => {
          setTop(value);
          setFind('');
          setOpen(!open);
        }}
      >
        <span className={value.length ? undefined : styles.dropAll}>
          {!value.length
            ? t('filter.all')
            : names.length > 2
              ? t('filter.andMore', { v0: String(names[0]), n: names.length - 1 })
              : names.map(String).join(', ')}
        </span>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open && (
        <div className={styles.dropBody}>
          <div className={styles.dropFind}>
            <Search size={14} aria-hidden />
            <input
              autoFocus
              value={find}
              placeholder={t('filter.findIn')}
              aria-label={`${label} ${t('filter.findIn')}`}
              onChange={(e) => setFind(e.target.value)}
            />
            {value.length > 0 && (
              <button type="button" onClick={() => onChange([])}>
                {t('filter.clear')}
              </button>
            )}
          </div>
          <div className={styles.dropList} role="group" aria-label={label}>
            {rows.slice(0, MAX_ROWS).map((o) => (
              <div key={o.value} className={styles.dropRow}>
                <Checkbox
                  size="sm"
                  label={String(o.label)}
                  checked={value.includes(o.value)}
                  onCheckedChange={() => toggle(o.value)}
                />
                {o.hint && <small>{o.hint}</small>}
              </div>
            ))}
            {!rows.length && <p>{t('filter.noHit')}</p>}
            {rows.length > MAX_ROWS && <p>{t('filter.moreHit')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
