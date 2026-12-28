import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { fmtDateTime } from '../lib/dateFormat';
import { MENU_CATALOG } from '@tongin/shared';
import { useMenuLabel } from '../lib/menu';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import {
  downloadedText,
  exportSummary,
  type AccessRequest,
} from '../components/dataAccess/exportSummary';
import {
  Button,
  ConfirmModal,
  DataTable,
  FormModal,
  ListPage,
  Modal,
  SegmentedControl,
  StatusBadge,
  Textarea,
  useToast,
  type Column,
  type Row,
  type StatusMap,
} from '../components/ui';
import styles from './CeoApprovals.module.css';

const MINUTES = [20, 40, 60, 120, 240];

type Req = Row & AccessRequest;
interface Holder extends Row {
  userId: string;
  employeeId: string | null;
  name: string;
  position: string | null;
  orgName: string | null;
}
interface Candidate {
  employeeId: string;
  name: string;
  position: string | null;
  orgName: string | null;
}

/** 대표 승인 — 1년 지난 데이터 열람 요청 승인 + 토스 권한 줄 사람 정하기 */
export default function CeoApprovals() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canData = can('DATA_ACCESS.APPROVE');
  const canToss = can('LEAD.TOSS_GRANT');
  const [tab, setTab] = useState(canData ? 'requests' : 'toss');

  return (
    <ListPage title={t('dacc.pageTitle')} subtitle={t('dacc.pageDesc')} fit>
      {canData && canToss && (
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'requests', label: t('dacc.tabRequests') },
            { value: 'toss', label: t('dacc.tabToss') },
          ]}
        />
      )}
      {tab === 'requests' && canData ? <Requests /> : canToss ? <TossHolders /> : null}
    </ListPage>
  );
}

function Requests() {
  const { t } = useTranslation();
  const toast = useToast();
  const menuLabel = useMenuLabel();
  const { touch } = useUpdatedAt();
  const [status, setStatus] = useState('PENDING');
  const [rows, setRows] = useState<Req[]>([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<Req | null>(null);
  const [minutes, setMinutes] = useState('40');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api<Req[]>(`/data-access/requests?status=${status}`));
      touch();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    } finally {
      setLoading(false);
    }
  }, [status, toast, t, touch]);
  useEffect(() => {
    void load();
  }, [load]);

  const ST: StatusMap = useMemo(
    () => ({
      PENDING: { label: t('dacc.st.PENDING'), color: 'warning' },
      APPROVED: { label: t('dacc.st.APPROVED'), color: 'success' },
      REJECTED: { label: t('dacc.st.REJECTED'), color: 'error' },
      CANCELED: { label: t('dacc.st.CANCELED'), color: 'neutral' },
      EXPIRED: { label: t('dacc.st.EXPIRED'), color: 'neutral' },
    }),
    [t],
  );
  const kindOf = (r: Req) =>
    t(
      r.kind !== 'EXPORT'
        ? 'dacc.kind.VIEW'
        : r.params?.unmask
          ? 'dacc.kind.EXPORT_OPEN'
          : 'dacc.kind.EXPORT',
    );
  const stOf = (r: Req) => (r.expired ? 'EXPIRED' : r.status);
  // 주소의 첫 마디로 메뉴를 찾는다(메뉴 키와 주소가 다를 수 있다 — /sms-history)
  const screen = (m: string | null) => {
    if (!m) return '-';
    const first = m.split('/')[1] ?? '';
    return menuLabel(MENU_CATALOG.find((x) => x.path === `/${first}`)?.key ?? first);
  };

  const cols: Column[] = [
    {
      title: t('dacc.col.at'),
      dataIndex: 'createdAt',
      width: 175,
      render: (r) => fmtDateTime(r.createdAt as string),
    },
    {
      title: t('dacc.col.who'),
      dataIndex: 'requesterName',
      width: 180,
      render: (r) => {
        const x = r as Req;
        const sub = [x.requesterPosition, x.requesterOrg].filter(Boolean).join(' · ');
        return (
          <span className={styles.who}>
            <b>{x.requesterName}</b>
            {sub && <small>{sub}</small>}
          </span>
        );
      },
    },
    {
      title: t('dacc.col.menu'),
      dataIndex: 'menu',
      width: 120,
      render: (r) => screen(r.menu as string | null),
    },
    {
      title: t('dacc.col.kind'),
      dataIndex: 'kind',
      width: 150,
      render: (r) => kindOf(r as Req),
    },
    { title: t('dacc.col.reason'), dataIndex: 'reason' },
    {
      title: t('dacc.col.minutes'),
      dataIndex: 'minutes',
      width: 80,
      render: (r) =>
        r.kind === 'EXPORT' ? t('dacc.exp.h24') : t('dacc.minN', { v0: r.minutes as number }),
    },
    {
      title: t('dacc.col.status'),
      dataIndex: 'status',
      width: 90,
      render: (r) => <StatusBadge value={stOf(r as Req)} map={ST} />,
      exportValue: (r) => ST[stOf(r as Req)]?.label ?? '',
    },
    {
      title: t('dacc.col.decided'),
      dataIndex: 'deciderName',
      width: 230,
      render: (r) =>
        r.decidedAt
          ? `${(r.deciderName as string) ?? ''} · ${fmtDateTime(r.decidedAt as string)}`
          : '-',
    },
    {
      title: t('dacc.col.until'),
      dataIndex: 'expiresAt',
      width: 175,
      render: (r) => (r.expiresAt ? fmtDateTime(r.expiresAt as string) : '-'),
    },
  ];

  const open = (r: Row) => {
    const x = r as Req;
    setSel(x);
    setMinutes(String(x.minutes));
    setNote('');
  };
  const decide = async (approve: boolean) => {
    if (!sel) return;
    setBusy(true);
    try {
      await api(`/data-access/requests/${sel.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          approve,
          ...(sel.kind !== 'EXPORT' && { minutes: Number(minutes) }),
          note,
        }),
      });
      toast({ type: 'success', title: approve ? t('dacc.approved') : t('dacc.rejected') });
      setSel(null);
      await load();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    } finally {
      setBusy(false);
    }
  };
  const pending = sel?.status === 'PENDING';

  return (
    <>
      <DataTable
        columns={cols}
        rows={rows}
        loading={loading}
        rowKey="id"
        fit
        onRowClick={open}
        tabs={
          <SegmentedControl
            value={status}
            onChange={setStatus}
            options={[
              { value: 'PENDING', label: t('dacc.onlyPending') },
              { value: 'ALL', label: t('dacc.all') },
            ]}
          />
        }
      />
      <Modal
        open={!!sel}
        onOpenChange={(o) => !o && setSel(null)}
        title={t('dacc.decideTitle')}
        size="sm"
        footer={
          pending ? (
            <>
              <Button variant="outline" onClick={() => decide(false)} disabled={busy}>
                {t('dacc.reject')}
              </Button>
              <Button onClick={() => decide(true)} disabled={busy}>
                {t('dacc.approve')}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setSel(null)}>
              {t('dacc.close')}
            </Button>
          )
        }
      >
        {sel && (
          <div className={styles.detail}>
            <dl>
              <dt>{t('dacc.col.who')}</dt>
              <dd>
                {sel.requesterName}
                {sel.requesterOrg && ` · ${sel.requesterOrg}`}
              </dd>
              <dt>{t('dacc.col.at')}</dt>
              <dd>{fmtDateTime(sel.createdAt)}</dd>
              <dt>{t('dacc.col.menu')}</dt>
              <dd>{screen(sel.menu)}</dd>
              <dt>{t('dacc.col.kind')}</dt>
              <dd>{kindOf(sel)}</dd>
              {sel.kind === 'EXPORT' &&
                sel.params &&
                exportSummary(t, sel.params, sel.rowCount).map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </Fragment>
                ))}
              {sel.kind === 'EXPORT' && sel.status === 'APPROVED' && (
                <>
                  <dt>{t('dacc.exp.download')}</dt>
                  <dd>{downloadedText(t, sel.downloadedAt)}</dd>
                </>
              )}
              <dt>{t('dacc.col.reason')}</dt>
              <dd className={styles.reason}>{sel.reason}</dd>
              <dt>{t('dacc.col.status')}</dt>
              <dd>
                <StatusBadge value={stOf(sel)} map={ST} />
              </dd>
              {sel.decisionNote && (
                <>
                  <dt>{t('dacc.note')}</dt>
                  <dd>{sel.decisionNote}</dd>
                </>
              )}
            </dl>
            {pending && (
              <>
                {sel.kind === 'EXPORT' ? (
                  <p className={styles.hint}>{t('dacc.exp.approveHint')}</p>
                ) : (
                  <>
                    <label className={styles.label}>{t('dacc.minutes')}</label>
                    <SegmentedControl
                      value={minutes}
                      onChange={setMinutes}
                      options={MINUTES.map((m) => ({
                        value: String(m),
                        label: t('dacc.minN', { v0: m }),
                      }))}
                    />
                  </>
                )}
                <label className={styles.label}>{t('dacc.note')}</label>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={300}
                />
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function TossHolders() {
  const { t } = useTranslation();
  const toast = useToast();
  const [rows, setRows] = useState<Holder[]>([]);
  const [loading, setLoading] = useState(true);
  const [cands, setCands] = useState<Candidate[]>([]);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Holder | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api<Holder[]>('/toss-holders'));
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
    } finally {
      setLoading(false);
    }
  }, [toast, t]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (adding && !cands.length)
      void api<Candidate[]>('/toss-holders/candidates')
        .then(setCands)
        .catch(() => undefined);
  }, [adding, cands.length]);

  const save = async (employeeIds: string[]) => {
    const next = await api<Holder[]>('/toss-holders', {
      method: 'PUT',
      body: JSON.stringify({ employeeIds }),
    });
    setRows(next);
    toast({ type: 'success', title: t('dacc.tossSaved') });
  };
  const ids = rows.map((r) => r.employeeId).filter((x): x is string => !!x);

  const cols: Column[] = [
    { title: t('dacc.col.who'), dataIndex: 'name', width: 160 },
    { title: t('employees.flt.position'), dataIndex: 'position', width: 120 },
    { title: t('employees.flt.org'), dataIndex: 'orgName' },
    {
      title: '',
      width: 90,
      render: (r) => (
        <Button size="sm" variant="ghost" onClick={() => setRemoving(r as Holder)}>
          {t('dacc.tossRemove')}
        </Button>
      ),
    },
  ];

  return (
    <>
      <p className={styles.hint}>{t('dacc.tossHint')}</p>
      <DataTable
        columns={cols}
        rows={rows}
        loading={loading}
        rowKey="userId"
        fit
        toolbarActions={
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            + {t('dacc.tossAdd')}
          </Button>
        }
      />
      <FormModal
        open={adding}
        onOpenChange={setAdding}
        title={t('dacc.tossAdd')}
        fields={[
          {
            name: 'employeeId',
            label: t('dacc.tossPick'),
            type: 'select',
            searchable: true,
            required: true,
            options: cands
              .filter((c) => !ids.includes(c.employeeId))
              .map((c) => ({
                value: c.employeeId,
                label: [c.name, c.position, c.orgName].filter(Boolean).join(' · '),
              })),
          },
        ]}
        onSubmit={async (v) => {
          await save([...ids, String(v.employeeId)]);
        }}
      />
      <ConfirmModal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('dacc.tossRemove')}
        message={t('dacc.tossRemoveConfirm', { v0: removing?.name ?? '' })}
        confirmLabel={t('dacc.tossRemove')}
        danger
        onConfirm={async () => {
          if (!removing) return;
          try {
            await save(ids.filter((id) => id !== removing.employeeId));
          } catch (e) {
            toast({ type: 'error', title: e instanceof ApiError ? e.message : t('dacc.failed') });
          }
          setRemoving(null);
        }}
      />
    </>
  );
}
