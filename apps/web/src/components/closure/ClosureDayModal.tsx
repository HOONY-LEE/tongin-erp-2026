import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { Button, Input, Modal, Select, useToast } from '../ui';
import { useClosureRights, type Closure, type ClosureLog } from './useClosures';
import styles from './closureDayModal.module.css';

/**
 * 하루의 이사일 마감 — 지점별 마감을 보고, 걸고, 푼다(캘린더 '이사일 마감'에서 날짜·마감을 누르면).
 */
export function ClosureDayModal({
  date,
  closures,
  leads,
  onClose,
  onChanged,
}: {
  date: string | null;
  closures: Closure[];
  leads: number;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { hq, ownOrgId, branches, canEdit, can } = useClosureRights();
  const [orgId, setOrgId] = useState('ALL');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<ClosureLog[]>([]);
  // 마감 걸기·풀기 — 본사 직원·본부장은 모든 지점, 지점장은 자기 지점(누가 했는지 기록에 남는다)
  const editable = can;

  const loadLogs = async (d: string) => {
    try {
      setLogs(await api<ClosureLog[]>(`/move-closures/logs?date=${d}`));
    } catch {
      setLogs([]);
    }
  };
  useEffect(() => {
    if (!date) return;
    setOrgId(hq ? 'ALL' : ownOrgId);
    setMemo('');
    void loadLogs(date);
  }, [date, hq, ownOrgId]);

  const add = async () => {
    if (!date) return;
    setBusy(true);
    try {
      await api('/move-closures', {
        method: 'POST',
        body: JSON.stringify({
          date,
          orgUnitId: orgId && orgId !== 'ALL' ? orgId : null,
          memo: memo || undefined,
          kind: 'CLOSED',
        }),
      });
      setMemo('');
      await onChanged();
      await loadLogs(date);
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('misc2.closeFailed') });
    } finally {
      setBusy(false);
    }
  };
  const remove = async (c: Closure) => {
    setBusy(true);
    try {
      await api(`/move-closures/${c.id}`, { method: 'DELETE' });
      await onChanged();
      if (date) await loadLogs(date);
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('misc2.reopenFailed') });
    } finally {
      setBusy(false);
    }
  };
  const orgOptions = [
    ...(hq ? [{ value: 'ALL', label: t('misc2.allBranches') }] : []),
    ...branches.filter((b) => hq || b.id === ownOrgId).map((b) => ({ value: b.id, label: b.name })),
  ];

  return (
    <Modal
      open={!!date}
      onOpenChange={(o) => !o && onClose()}
      title={
        date
          ? t('misc2.closureTitle', {
              v0: Number(date.slice(5, 7)),
              v1: Number(date.slice(8)),
              v2: leads,
            })
          : ''
      }
    >
      {date && (
        <div className={styles.body}>
          {closures.length ? (
            <ul className={styles.list}>
              {closures.map((c) => (
                <li key={c.id}>
                  <b>{c.orgName ?? t('misc2.allBranches')}</b>
                  <span className={styles.closed}>{t('misc2.closure')}</span>
                  {c.memo && <span className={styles.memo}>{c.memo}</span>}
                  {c.byName && (
                    <span className={styles.memo}>
                      {t('cc.closedBy', { v0: c.byName, v1: c.at ? fmtDateTime(c.at) : '' })}
                    </span>
                  )}
                  {canEdit(c.orgUnitId) && (
                    <button
                      type="button"
                      aria-label={t('misc2.reopenTip')}
                      disabled={busy}
                      onClick={() => void remove(c)}
                    >
                      <X size={14} /> {t('misc2.reopen')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t('misc2.noClosed')}</p>
          )}
          {editable && (
            <div className={styles.addRow}>
              <Select
                value={orgId}
                onValueChange={setOrgId}
                options={orgOptions}
                placeholder={t('misc2.branch')}
                aria-label={t('misc2.branchToClose')}
              />
              <Input
                value={memo}
                placeholder={t('misc2.closureMemoPh')}
                maxLength={300}
                onChange={(e) => setMemo(e.target.value)}
              />
              <Button variant="primary" size="sm" disabled={busy} onClick={() => void add()}>
                {t('misc2.add')}
              </Button>
            </div>
          )}
          <h4 className={styles.logHead}>{t('misc2.closureLog')}</h4>
          {logs.length ? (
            <ul className={styles.log}>
              {logs.map((l) => (
                <li key={l.id}>
                  <span className={styles.logAt}>{fmtDateTime(l.at)}</span>
                  <b>{l.byName ?? '-'}</b>
                  <span>{l.orgName ?? t('misc2.allBranches')}</span>
                  <span className={l.action === 'CLOSED' ? styles.closed : styles.open}>
                    {l.action === 'CLOSED' ? t('misc2.closure') : t('cc.cal.OPEN')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t('misc2.noClosureLog')}</p>
          )}
        </div>
      )}
    </Modal>
  );
}
