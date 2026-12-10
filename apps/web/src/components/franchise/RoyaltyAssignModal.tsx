import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FranchiseBranchRow, RoyaltyPlan } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, Modal, SearchInput, useToast } from '../ui';
import styles from './RoyaltyPlansModal.module.css';

const METRO = /^(서울|경기|인천)/;
/** 주소로 고를 옵션 — 옵션 이름에 '강남'·'서초' / '수도권' / '지방'이 들어 있으면 그것 */
function guessPlan(addr: string | null, plans: RoyaltyPlan[]): string | null {
  if (!addr) return null;
  const a = addr.replace(/특별시|광역시|특별자치시|특별자치도|도(?=\s)/g, '').trim();
  const find = (re: RegExp) => plans.find((p) => re.test(p.name))?.id ?? null;
  if (/^서울\s*(강남구|서초구)/.test(a)) return find(/강남|서초/) ?? find(/수도권/);
  if (METRO.test(a)) return find(/수도권/);
  return find(/지방/);
}

/**
 * 지점별 상호이용료 한꺼번에 지정 — 지점마다 옵션을 고르고 한 번에 저장한다.
 * [빈 지점 주소로 채우기]는 서울 강남·서초 → 강남·서초, 서울·경기·인천 → 수도권, 그 밖 → 지방 옵션.
 */
export function RoyaltyAssignModal({
  open,
  rows,
  onClose,
  onSaved,
}: {
  open: boolean;
  rows: FranchiseBranchRow[];
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [plans, setPlans] = useState<RoyaltyPlan[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useMemo(() => rows.filter((r) => r.status !== 'TERMINATED'), [rows]);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setPick(Object.fromEntries(live.map((r) => [r.orgUnitId, r.royaltyPlanId ?? ''])));
    api<RoyaltyPlan[]>('/franchise/royalty-plans')
      .then(setPlans)
      .catch(() => setPlans([]));
  }, [open, live]);

  const changed = live.filter((r) => (pick[r.orgUnitId] ?? '') !== (r.royaltyPlanId ?? ''));
  const emptyN = live.filter((r) => !pick[r.orgUnitId]).length;
  const shown = live.filter((r) => !q.trim() || `${r.name} ${r.addr ?? ''}`.includes(q.trim()));

  const fill = () => {
    const next = { ...pick };
    let n = 0;
    for (const r of live)
      if (!next[r.orgUnitId]) {
        const g = guessPlan(r.addr, plans);
        if (g) {
          next[r.orgUnitId] = g;
          n += 1;
        }
      }
    setPick(next);
    toast({ type: 'info', title: t('royalty.filled', { v0: n }) });
  };

  const save = async () => {
    if (!changed.length) return onClose();
    setBusy(true);
    try {
      await api('/franchise/royalty-assign', {
        method: 'PUT',
        body: JSON.stringify({
          items: changed.map((r) => ({
            orgUnitId: r.orgUnitId,
            royaltyPlanId: pick[r.orgUnitId] || null,
          })),
        }),
      });
      toast({ type: 'success', title: t('royalty.assigned', { v0: changed.length }) });
      await onSaved();
      onClose();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('royalty.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('royalty.assignTitle')}
      size="lg"
    >
      <div className={styles.body}>
        <p className={styles.hint}>{t('royalty.assignHint')}</p>
        <div className={styles.foot}>
          <SearchInput value={q} onChange={setQ} placeholder={t('royalty.findBranch')} />
          <span className={styles.count}>{t('royalty.emptyN', { v0: emptyN })}</span>
          <Button variant="outline" size="sm" onClick={fill} disabled={!emptyN || !plans.length}>
            {t('royalty.fill')}
          </Button>
        </div>
        <div className={`${styles.list} ${styles.assignList}`}>
          {shown.map((r) => (
            <label key={r.orgUnitId} className={styles.assignRow}>
              <span className={styles.assignName}>
                <b>{r.name}</b>
                <small>{r.addr ?? '-'}</small>
              </span>
              <select
                className={`${styles.assignSelect} ${
                  (pick[r.orgUnitId] ?? '') !== (r.royaltyPlanId ?? '') ? styles.assignChanged : ''
                }`}
                value={pick[r.orgUnitId] ?? ''}
                onChange={(e) => setPick((p) => ({ ...p, [r.orgUnitId]: e.target.value }))}
              >
                <option value="">
                  {r.royalty && !r.royaltyPlanId
                    ? `${t('royalty.custom')} ${r.royalty.toLocaleString()}`
                    : t('royalty.none')}
                </option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.amount.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className={styles.foot}>
          <span className={styles.count}>{t('royalty.changedN', { v0: changed.length })}</span>
          <span style={{ flex: 1 }} />
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void save()} disabled={busy || !changed.length}>
            {t('common.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
