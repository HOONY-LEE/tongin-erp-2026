import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { RoyaltyPlan } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, Input, Modal, useToast } from '../ui';
import styles from './RoyaltyPlansModal.module.css';

interface Draft {
  id?: string;
  name: string;
  amount: string;
  branchCount: number;
}

/**
 * 가맹상호이용료 옵션 — 지역 대신 옵션 몇 가지(지방 80만 · 수도권 100만 · 강남·서초 150만 …)를 두고
 * 지점마다 하나를 고른다(가맹점 정보 수정). 옵션 금액을 바꾸면 그 옵션을 쓰는 지점이 모두 바뀐다.
 */
export function RoyaltyPlansModal({
  open,
  editable,
  onClose,
  onSaved,
}: {
  open: boolean;
  editable: boolean;
  onClose: () => void;
  onSaved: (plans: RoyaltyPlan[]) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [rows, setRows] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    api<RoyaltyPlan[]>('/franchise/royalty-plans')
      .then((ps) =>
        setRows(
          ps.map((p) => ({
            id: p.id,
            name: p.name,
            amount: String(p.amount),
            branchCount: p.branchCount,
          })),
        ),
      )
      .catch(() => setRows([]));
  }, [open]);

  const set = (i: number, patch: Partial<Draft>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    const items = rows.map((r) => ({
      ...(r.id && { id: r.id }),
      name: r.name.trim(),
      amount: Number(r.amount.replace(/\D/g, '') || 0),
    }));
    if (items.some((x) => !x.name)) {
      toast({ type: 'error', title: t('royalty.needName') });
      return;
    }
    setBusy(true);
    try {
      const saved = await api<RoyaltyPlan[]>('/franchise/royalty-plans', {
        method: 'PUT',
        body: JSON.stringify({ items }),
      });
      toast({ type: 'success', title: t('royalty.saved') });
      onClose();
      await onSaved(saved);
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('royalty.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={t('royalty.title')}>
      <div className={styles.body}>
        <p className={styles.hint}>{t('royalty.hint')}</p>
        <div className={styles.head}>
          <span>{t('royalty.name')}</span>
          <span>{t('royalty.amount')}</span>
          <span>{t('royalty.branches')}</span>
          <span />
        </div>
        <div className={styles.list}>
          {rows.map((r, i) => (
            <div key={r.id ?? `new-${i}`} className={styles.row}>
              <Input
                value={r.name}
                maxLength={40}
                disabled={!editable}
                placeholder={t('royalty.namePh')}
                onChange={(e) => set(i, { name: e.target.value })}
              />
              <Input
                value={r.amount ? Number(r.amount).toLocaleString('ko-KR') : ''}
                inputMode="numeric"
                disabled={!editable}
                placeholder="1,000,000"
                onChange={(e) => set(i, { amount: e.target.value.replace(/\D/g, '') })}
              />
              <span className={styles.count}>{t('royalty.branchN', { v0: r.branchCount })}</span>
              {editable ? (
                <button
                  type="button"
                  className={styles.del}
                  aria-label={t('royalty.remove')}
                  title={r.branchCount ? t('royalty.removeUsed') : t('royalty.remove')}
                  onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                >
                  <Trash2 size={14} />
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
          {!rows.length && <p className={styles.empty}>{t('royalty.empty')}</p>}
        </div>
        {editable && (
          <div className={styles.foot}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRows((rs) => [...rs, { name: '', amount: '', branchCount: 0 }])}
            >
              <Plus size={14} /> {t('royalty.add')}
            </Button>
            <span className={styles.grow} />
            <Button variant="ghost" size="sm" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" size="sm" loading={busy} onClick={() => void save()}>
              {t('common.save')}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
