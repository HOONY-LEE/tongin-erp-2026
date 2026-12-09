import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../lib/api';
import { Button, Modal, SearchInput, Spinner, useToast } from '../ui';
import styles from './BranchTossModal.module.css';

interface Suggestion {
  orgUnitId: string;
  name: string;
  addr: string | null;
  distanceKm: number | null;
  closed: boolean;
  territory: boolean;
  rejected: boolean;
}
interface Suggestions {
  moveDate: string | null;
  hasOrigin: boolean;
  allClosed: boolean;
  branches: Suggestion[];
}

/** 추천 표시를 붙일 개수(마감 아닌 가까운 지점) */
const PICKS = 3;

/**
 * 지점에 넘기기 — 본사 접수(새 접수·반려 건)를 사람이 골라 가맹점에 넘긴다.
 * 출발지에서 가까운 순(담당 지역 지점 먼저)으로 보여 주고, 이사 날짜에 마감한 지점은 고를 수 없다.
 */
export function BranchTossModal({
  leadId,
  open,
  onClose,
  onDone,
}: {
  leadId: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState<Suggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setData(null);
    setError(null);
    setPicked(null);
    setQ('');
    api<Suggestions>(`/leads/${leadId}/branch-suggestions`)
      .then(setData)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [open, leadId]);

  const recommended = useMemo(
    () =>
      new Set(
        (data?.branches ?? [])
          .filter((b) => !b.closed && !b.rejected)
          .slice(0, PICKS)
          .map((b) => b.orgUnitId),
      ),
    [data],
  );
  const shown = (data?.branches ?? []).filter(
    (b) => !q.trim() || b.name.includes(q.trim()) || (b.addr ?? '').includes(q.trim()),
  );
  const target = data?.branches.find((b) => b.orgUnitId === picked);

  const submit = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      await api(`/leads/${leadId}/toss`, {
        method: 'POST',
        body: JSON.stringify({ orgUnitId: picked }),
      });
      toast({ type: 'success', title: t('toss.done', { v0: target?.name ?? '' }) });
      onClose();
      await onDone();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('toss.failed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={t('toss.title')} size="md">
      <div className={styles.body}>
        <p className={styles.hint}>
          {data?.moveDate ? t('toss.hintDate', { v0: data.moveDate }) : t('toss.hintNoDate')}
          {data && !data.hasOrigin && ` ${t('toss.noOrigin')}`}
        </p>
        {data?.allClosed && <p className={styles.warn}>{t('toss.allClosed')}</p>}
        <SearchInput value={q} onChange={setQ} placeholder={t('toss.find')} />
        <div className={styles.list}>
          {error ? (
            <p className={styles.center}>{error}</p>
          ) : !data ? (
            <div className={styles.center}>
              <Spinner />
            </div>
          ) : !shown.length ? (
            <p className={styles.center}>{t('ui.noMatch')}</p>
          ) : (
            shown.map((b) => (
              <button
                key={b.orgUnitId}
                type="button"
                disabled={b.closed}
                className={`${styles.row} ${picked === b.orgUnitId ? styles.on : ''}`}
                onClick={() => setPicked(b.orgUnitId)}
              >
                <span className={styles.main}>
                  <b>{b.name}</b>
                  {recommended.has(b.orgUnitId) && (
                    <i className={styles.tagPick}>{t('toss.recommended')}</i>
                  )}
                  {b.territory && <i className={styles.tagArea}>{t('toss.territory')}</i>}
                  {b.closed && <i className={styles.tagClosed}>{t('toss.closed')}</i>}
                  {b.rejected && <i className={styles.tagRejected}>{t('toss.rejected')}</i>}
                </span>
                <span className={styles.km}>
                  {b.distanceKm != null ? t('toss.km', { v0: b.distanceKm }) : ''}
                </span>
                {b.addr && <span className={styles.addr}>{b.addr}</span>}
              </button>
            ))
          )}
        </div>
        <div className={styles.foot}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!picked}
            loading={busy}
            onClick={() => void submit()}
          >
            {target ? t('toss.submitTo', { v0: target.name }) : t('toss.submit')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
