import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useToast } from '@sunghoon_lee/akron-ui';
import { datePresets, type FilterValues } from './FilterButton';
import styles from './FilterButton.module.css';

interface Saved {
  id: string;
  name: string;
  values: Record<string, unknown>;
}
type Obj = Record<string, unknown>;

/** 저장할 모양 — '최근 7일'처럼 고른 기간은 날짜가 아니라 '최근 7일'로 남긴다(다음에 열어도 그날 기준) */
function pack(v: FilterValues): Obj {
  const out: Obj = {};
  for (const [k, x] of Object.entries(v)) {
    if (!x || (Array.isArray(x) && !x.length)) continue;
    if (typeof x === 'object' && !Array.isArray(x)) {
      if (!x.from && !x.to) continue;
      const p = datePresets().find((d) => d.range.from === x.from && d.range.to === x.to);
      out[k] = p ? { preset: p.key, ...(x.on && { on: x.on }) } : x;
    } else out[k] = x;
  }
  return out;
}
function unpack(v: Obj): FilterValues {
  const out: FilterValues = {};
  for (const [k, x] of Object.entries(v)) {
    const o = x as { preset?: string; on?: string };
    const p = o?.preset && datePresets().find((d) => d.key === o.preset);
    out[k] = p ? { ...p.range, ...(o.on && { on: o.on }) } : (x as FilterValues[string]);
  }
  return out;
}
/** 고른 순서가 달라도 같은 조건이면 같게 */
const same = (v: Obj) =>
  JSON.stringify(
    Object.keys(v)
      .sort()
      .map((k) => {
        const x = v[k];
        if (Array.isArray(x)) return [k, [...x].sort()];
        if (x && typeof x === 'object') return [k, Object.entries(x).sort()];
        return [k, x];
      }),
  );

/** 내 필터 — 지금 고른 조건에 이름을 붙여 저장하고, 눌러서 다시 쓴다(로그인한 사람마다 따로) */
export function SavedFilters({
  screen,
  value,
  onChange,
}: {
  screen: string;
  value: FilterValues;
  onChange: (v: FilterValues) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [items, setItems] = useState<Saved[] | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** 지울지 묻는 중인 필터 */
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api<Saved[]>(`/me/filters?screen=${screen}`)
      .then((r) => live && setItems(r))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [screen]);

  const packed = pack(value);
  const now = same(packed);
  const any = Object.keys(packed).length > 0;
  const fail = (e: unknown) =>
    toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });

  const save = async () => {
    const n = name?.trim();
    if (!n || busy) return;
    setBusy(true);
    try {
      const r = await api<Saved>('/me/filters', {
        method: 'PUT',
        body: JSON.stringify({ screen, name: n, values: packed }),
      });
      setItems((xs) =>
        xs?.some((x) => x.id === r.id)
          ? xs.map((x) => (x.id === r.id ? r : x))
          : [...(xs ?? []), r],
      );
      setName(null);
      toast({ type: 'success', title: t('filter.saved') });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await api(`/me/filters/${id}`, { method: 'DELETE' });
      setItems((xs) => xs?.filter((x) => x.id !== id) ?? null);
    } catch (e) {
      fail(e);
    } finally {
      setAsking(null);
    }
  };

  if (!items) return null;
  const overwrite = !!name?.trim() && items.some((x) => x.name === name.trim());
  return (
    <div className={styles.field}>
      <span className={styles.label}>{t('filter.mine')}</span>
      {items.length > 0 && (
        <div className={styles.savedRow}>
          {items.map((s) =>
            asking === s.id ? (
              <span key={s.id} className={styles.savedAsk}>
                {t('filter.askDelete', { v0: s.name })}
                <button type="button" onClick={() => void remove(s.id)}>
                  {t('common.delete')}
                </button>
                <button type="button" onClick={() => setAsking(null)}>
                  {t('common.cancel')}
                </button>
              </span>
            ) : (
              <span
                key={s.id}
                className={`${styles.savedChip} ${any && same(s.values) === now ? styles.savedOn : ''}`}
              >
                <button
                  type="button"
                  aria-pressed={any && same(s.values) === now}
                  onClick={() => onChange(unpack(s.values))}
                >
                  {s.name}
                </button>
                <button
                  type="button"
                  aria-label={t('filter.askDelete', { v0: s.name })}
                  onClick={() => setAsking(s.id)}
                >
                  <X size={12} aria-hidden />
                </button>
              </span>
            ),
          )}
        </div>
      )}
      {name === null ? (
        <button
          type="button"
          className={styles.saveOpen}
          disabled={!any}
          onClick={() => setName('')}
        >
          <Plus size={14} aria-hidden />
          {t(any ? 'filter.saveNow' : 'filter.saveHint')}
        </button>
      ) : (
        <div className={styles.saveForm}>
          <input
            className={styles.find}
            autoFocus
            value={name}
            maxLength={30}
            placeholder={t('filter.namePh')}
            aria-label={t('filter.namePh')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save();
              if (e.key === 'Escape') {
                e.stopPropagation();
                setName(null);
              }
            }}
          />
          <button type="button" disabled={!name.trim() || busy} onClick={() => void save()}>
            {t(overwrite ? 'filter.overwrite' : 'common.save')}
          </button>
          <button type="button" onClick={() => setName(null)}>
            {t('common.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}
