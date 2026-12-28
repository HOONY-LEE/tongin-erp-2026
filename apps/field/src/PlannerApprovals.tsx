import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { exportSummary, type AccessRequest } from '@web/components/dataAccess/exportSummary';
import { api, ApiError } from '@web/lib/api';
import { fmtDateTime } from '@web/lib/dateFormat';
import { usePhoneTitle } from './AppShell';
import { isApprover, useReload } from './approver';
import { ConfirmModal, ListSkeleton, useToast } from './ui';
import s from './planner.module.css';

/** 대표 승인 — 내보내기·1년 지난 데이터 열람 요청을 휴대폰에서 바로 처리한다(웹 '대표 승인'과 같은 요청) */
export default function PlannerApprovals() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  usePhoneTitle(t('plan.cards.approvals'));
  const allowed = isApprover(user);
  const [rows, setRows] = useState<AccessRequest[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ row: AccessRequest; approve: boolean } | null>(null);
  const load = useCallback(() => {
    api<AccessRequest[]>('/data-access/requests?status=ALL')
      .then((r) => {
        setRows(r);
        setError('');
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t('dacc.failed')));
  }, [t]);
  useReload(load, allowed);

  if (!allowed) return <div className={s.empty}>{t('plan.appr.notAllowed')}</div>;
  if (!rows) return error ? <div className={s.empty}>{error}</div> : <ListSkeleton rows={3} />;

  const decide = async () => {
    if (!ask || busy) return;
    setBusy(true);
    try {
      await api(`/data-access/requests/${ask.row.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ approve: ask.approve }),
      });
      toast({ type: 'success', title: t(ask.approve ? 'dacc.approved' : 'dacc.rejected') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    } finally {
      setBusy(false);
      setAsk(null);
      load();
    }
  };

  const kind = (r: AccessRequest) =>
    t(
      r.kind !== 'EXPORT'
        ? 'dacc.kind.VIEW'
        : r.params?.unmask
          ? 'dacc.kind.EXPORT_OPEN'
          : 'dacc.kind.EXPORT',
    );
  const facts = (r: AccessRequest): [string, string][] => [
    [t('dacc.col.reason'), r.reason],
    ...(r.kind === 'EXPORT' && r.params
      ? exportSummary(t, r.params, r.rowCount)
      : [[t('dacc.minutes'), t('dacc.minN', { v0: r.minutes })] as [string, string]]),
  ];
  const waiting = rows.filter((r) => r.status === 'PENDING');
  const done = rows.filter((r) => r.status !== 'PENDING' && r.status !== 'CANCELED').slice(0, 10);

  return (
    <>
      {waiting.length === 0 && (
        <div className={s.empty}>
          <ShieldCheck size={40} strokeWidth={1.5} aria-hidden />
          <div>{t('plan.appr.none')}</div>
        </div>
      )}
      {waiting.map((r) => (
        <article key={r.id} className={s.apprCard}>
          <header>
            <span className={s.apprKind}>{kind(r)}</span>
            <time className={s.muted}>{fmtDateTime(r.createdAt)}</time>
          </header>
          <h2>
            {r.requesterName}
            <small>{[r.requesterPosition, r.requesterOrg].filter(Boolean).join(' · ')}</small>
          </h2>
          <dl>
            {facts(r).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className={s.apprBtns}>
            <button
              type="button"
              className={s.btn}
              onClick={() => setAsk({ row: r, approve: false })}
            >
              {t('dacc.reject')}
            </button>
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              onClick={() => setAsk({ row: r, approve: true })}
            >
              {t('dacc.approve')}
            </button>
          </div>
        </article>
      ))}
      {done.length > 0 && (
        <section>
          <h2 className={s.sectionTitle}>{t('plan.appr.done')}</h2>
          <div className={s.agenda}>
            {done.map((r) => (
              <div key={r.id} className={s.apprDone}>
                <span>
                  <b>{r.requesterName}</b> {kind(r)}
                  <small>{r.reason}</small>
                </span>
                <span className={s.muted}>
                  {t(`dacc.st.${r.expired ? 'EXPIRED' : r.status}`)}
                  <small>{r.decidedAt && fmtDateTime(r.decidedAt)}</small>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      <ConfirmModal
        open={!!ask}
        onClose={() => setAsk(null)}
        title={t(ask?.approve ? 'plan.appr.okTitle' : 'plan.appr.noTitle')}
        message={
          ask
            ? t(
                !ask.approve
                  ? 'plan.appr.noMsg'
                  : ask.row.kind === 'EXPORT'
                    ? 'plan.appr.okExport'
                    : 'plan.appr.okView',
                { v0: ask.row.requesterName, v1: ask.row.minutes },
              )
            : ''
        }
        confirmLabel={t(ask?.approve ? 'dacc.approve' : 'dacc.reject')}
        danger={ask?.approve === false}
        onConfirm={decide}
      />
    </>
  );
}
