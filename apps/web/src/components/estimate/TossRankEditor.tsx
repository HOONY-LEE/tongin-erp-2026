import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { Button, Modal, SearchInput, Spinner, useToast } from '../ui';
import styles from './TossRankEditor.module.css';

export type RankKind = 'BRANCH' | 'PLANNER';
interface Item {
  id: string;
  name: string;
  sub: string | null;
  inactive?: boolean;
}

/**
 * 배정 순위표 고치기 — 가맹점 순위 또는 본사 플래너 순위.
 * 오른쪽에서 눌러 넣고, 왼쪽에서 위·아래로 순서를 바꾼다. 저장하면 1위부터 다시 매긴다.
 */
export function TossRankEditor({
  kind,
  open,
  onClose,
  onSaved,
}: {
  kind: RankKind;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [list, setList] = useState<Item[] | null>(null);
  const [cands, setCands] = useState<Item[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  // 부모가 다시 그려져도 목록을 다시 받지 않게
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setList(null);
    setQ('');
    Promise.all([api<Item[]>(`/toss-ranks/${kind}`), api<Item[]>(`/toss-ranks/${kind}/candidates`)])
      .then(([l, c]) => {
        setList(l);
        setCands(c);
      })
      .catch((e: unknown) => {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : String(e) });
        closeRef.current();
      });
  }, [open, kind, toast]);

  const inList = useMemo(() => new Set((list ?? []).map((x) => x.id)), [list]);
  // 지점은 이름으로만(sub는 주소), 직원은 이름·직책·소속으로 찾는다
  const plain = (v: string) => v.replace(/\s/g, '').toLowerCase();
  const term = plain(q);
  const shown = cands.filter(
    (c) =>
      !inList.has(c.id) &&
      plain(kind === 'BRANCH' ? c.name : `${c.name} ${c.sub ?? ''}`).includes(term),
  );

  const move = (i: number, d: -1 | 1) =>
    setList((prev) => {
      if (!prev) return prev;
      const j = i + d;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = async () => {
    if (!list) return;
    setBusy(true);
    try {
      await api(`/toss-ranks/${kind}`, {
        method: 'PUT',
        body: JSON.stringify({ ids: list.map((x) => x.id) }),
      });
      toast({ type: 'success', title: t('toss.rankSaved') });
      onSaved();
      onClose();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={kind === 'BRANCH' ? t('toss.editBranchRank') : t('toss.editPlannerRank')}
      size="lg"
    >
      <div className={styles.body}>
        <p className={styles.hint}>{t('toss.editHint')}</p>
        {!list ? (
          <div className={styles.center}>
            <Spinner />
          </div>
        ) : (
          <div className={styles.cols}>
            <div className={styles.col}>
              <b className={styles.head}>{t('toss.rankNow', { v0: list.length })}</b>
              <div className={styles.scroll}>
                {!list.length && <p className={styles.empty}>{t('toss.rankEmpty')}</p>}
                {list.map((x, i) => (
                  <div key={x.id} className={styles.item}>
                    <span className={styles.no}>{i + 1}</span>
                    <span className={styles.name}>
                      <b>{x.name}</b>
                      {x.inactive && <i>{t('toss.inactive')}</i>}
                      {x.sub && <small>{x.sub}</small>}
                    </span>
                    <button
                      type="button"
                      aria-label={t('toss.up')}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={t('toss.down')}
                      disabled={i === list.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={t('toss.remove')}
                      onClick={() => setList(list.filter((y) => y.id !== x.id))}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className={styles.col}>
              <SearchInput value={q} onChange={setQ} placeholder={t('toss.addFind')} />
              <div className={styles.scroll}>
                {!shown.length && <p className={styles.empty}>{t('ui.noMatch')}</p>}
                {shown.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={styles.cand}
                    onClick={() => setList([...list, c])}
                  >
                    <b>{c.name}</b>
                    {c.sub && <small>{c.sub}</small>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className={styles.foot}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!list}
            loading={busy}
            onClick={() => void save()}
          >
            {t('common.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
