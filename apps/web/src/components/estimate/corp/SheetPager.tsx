import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import c from './corp.module.css';

/** 장 넘기기 — "물품 정보 · 1장   < 1/2 >  [+추가]" (옛 기업이전 견적서와 같은 모양) */
export function SheetPager({
  title,
  count,
  value,
  onChange,
  onAdd,
  onRemove,
}: {
  title: string;
  count: number;
  value: number;
  onChange: (n: number) => void;
  onAdd?: () => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={c.pager}>
      <span className={c.pagerTitle}>
        {title} · <b>{t('corp.sheetNo', { n: value })}</b>
      </span>
      {onRemove && (
        <button
          type="button"
          className={c.pagerBtn}
          aria-label={t('corp.removeSheet')}
          title={t('corp.removeSheet')}
          onClick={onRemove}
        >
          <Trash2 size={16} />
        </button>
      )}
      <button
        type="button"
        className={c.pagerBtn}
        aria-label={t('corp.prevSheet')}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <span className={c.pagerNo}>
        {value} / {count}
      </span>
      <button
        type="button"
        className={c.pagerBtn}
        aria-label={t('corp.nextSheet')}
        disabled={value >= count}
        onClick={() => onChange(value + 1)}
      >
        <ChevronRight size={18} />
      </button>
      {onAdd && (
        <button type="button" className={c.pagerAdd} onClick={onAdd}>
          <Plus size={16} /> {t('corp.addSheet')}
        </button>
      )}
    </div>
  );
}
