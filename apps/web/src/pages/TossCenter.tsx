import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Map as MapIcon } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { fmtDate } from '../lib/dateFormat';
import { useMenuLabel } from '../lib/menu';
import { useUpdatedAt } from '../lib/useUpdatedAt';
import { SERVICE_LINES, codeLabel } from '../lib/leadCodes';
import {
  Button,
  DataTable,
  ListPage,
  SegmentedControl,
  Spinner,
  useToast,
  type Column,
  type Row,
} from '../components/ui';
import { BranchTossModal } from '../components/estimate/BranchTossModal';
import { TossRankEditor, type RankKind } from '../components/estimate/TossRankEditor';
import styles from './TossCenter.module.css';

type Tab = 'CONSULT' | 'ESTIMATE' | 'RANK';
interface QueueRow extends Row {
  id: string;
  leadNo: string;
  customerName: string;
  fromAddr: string;
  serviceLine: string | null;
  createdAt: string;
  moveDate: string | null;
  rejected: boolean;
  plannerName: string | null;
}

/**
 * 상담·견적 토스 — 토스 권한이 있는 사람의 메뉴.
 * 상담 토스: 본사에 있는(자동 배분 안 된) 상담 전 접수 → 가맹점 또는 본사 플래너.
 * 견적 토스: 본사가 상담해 계약금까지 들어온 건 → 가맹점.
 * 배분 순위: 가맹점 순위·본사 플래너 순위.
 */
export default function TossCenter() {
  const { t } = useTranslation();
  const menuLabel = useMenuLabel();
  const [tab, setTab] = useState<Tab>('CONSULT');

  return (
    <ListPage title={menuLabel('toss')} subtitle={t('toss.pageDesc')} fit>
      <SegmentedControl
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        options={[
          { value: 'CONSULT', label: t('toss.segConsult') },
          { value: 'ESTIMATE', label: t('toss.segEstimate') },
          { value: 'RANK', label: t('toss.segRank') },
        ]}
      />
      {tab === 'RANK' ? <Ranks /> : <Queue key={tab} kind={tab} />}
    </ListPage>
  );
}

function Queue({ kind }: { kind: 'CONSULT' | 'ESTIMATE' }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { touch } = useUpdatedAt();
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api<QueueRow[]>(`/toss-queue/${kind}`));
      touch();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.loadFailed') });
    } finally {
      setLoading(false);
    }
  }, [kind, toast, t, touch]);
  useEffect(() => {
    void load();
  }, [load]);

  const cols: Column[] = [
    {
      title: t('toss.col.leadNo'),
      dataIndex: 'leadNo',
      width: 160,
      render: (r) => (
        <span className={styles.no}>
          {r.leadNo as string}
          {(r as QueueRow).rejected && <i>{t('toss.rejectedBack')}</i>}
        </span>
      ),
    },
    { title: t('toss.col.customer'), dataIndex: 'customerName', width: 110 },
    { title: t('toss.col.from'), dataIndex: 'fromAddr' },
    {
      title: t('toss.col.type'),
      dataIndex: 'serviceLine',
      width: 130,
      render: (r) => codeLabel(SERVICE_LINES, r.serviceLine as string),
      exportValue: (r) => codeLabel(SERVICE_LINES, r.serviceLine as string),
    },
    {
      title: t('toss.col.createdAt'),
      dataIndex: 'createdAt',
      width: 130,
      render: (r) => fmtDate(r.createdAt),
      exportValue: (r) => fmtDate(r.createdAt),
    },
    {
      title: '',
      dataIndex: 'action',
      width: 150,
      mask: false,
      render: (r) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="primary" onClick={() => setTarget(r.id as string)}>
            {kind === 'CONSULT' ? t('toss.doConsult') : t('toss.doEstimate')}
          </Button>
        </span>
      ),
      exportValue: () => '',
    },
  ];

  return (
    <>
      <p className={styles.hint}>
        {kind === 'CONSULT' ? t('toss.queueConsultHint') : t('toss.queueEstimateHint')}
      </p>
      <DataTable
        columns={cols}
        rows={rows}
        loading={loading}
        rowKey="id"
        fit
        onRowClick={(r) => navigate(`/leads/${r.id as string}`)}
      />
      {target && (
        <BranchTossModal
          leadId={target}
          mode={kind === 'CONSULT' ? 'consult' : 'estimate'}
          open
          onClose={() => setTarget(null)}
          onDone={load}
        />
      )}
    </>
  );
}

interface RankItem {
  id: string;
  name: string;
  sub: string | null;
  inactive?: boolean;
  rank: number;
}

/** 배분 순위 — 가맹점 순위와 본사 플래너 순위를 나란히 보고 고친다 */
function Ranks() {
  return (
    <div className={styles.ranks}>
      <RankCard kind="BRANCH" />
      <RankCard kind="PLANNER" />
    </div>
  );
}

function RankCard({ kind }: { kind: RankKind }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [list, setList] = useState<RankItem[] | null>(null);
  const [edit, setEdit] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(() => {
    setList(null);
    api<RankItem[]>(`/toss-ranks/${kind}`)
      .then(setList)
      .catch((e: unknown) => {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : String(e) });
        setList([]);
      });
  }, [kind, toast]);
  useEffect(() => {
    load();
  }, [load]);
  const close = useCallback(() => setEdit(false), []);

  return (
    <section className={styles.card}>
      <header>
        <div>
          <b>{kind === 'BRANCH' ? t('toss.editBranchRank') : t('toss.editPlannerRank')}</b>
          <small>{kind === 'BRANCH' ? t('toss.branchRankDesc') : t('toss.plannerRankDesc')}</small>
        </div>
        <span className={styles.cardBtns}>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              navigate(kind === 'BRANCH' ? '/branch-territory' : '/branch-territory?kind=planner')
            }
          >
            <MapIcon size={14} /> {t('toss.areaMap')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEdit(true)}>
            {t('toss.editRank')}
          </Button>
        </span>
      </header>
      <div className={styles.cardBody}>
        {!list ? (
          <div className={styles.center}>
            <Spinner />
          </div>
        ) : !list.length ? (
          <p className={styles.center}>{t('toss.rankEmpty')}</p>
        ) : (
          list.map((x) => (
            <div key={x.id} className={styles.item}>
              <span className={styles.rank}>{x.rank}</span>
              <span className={styles.name}>
                <b>{x.name}</b>
                {x.inactive && <i>{t('toss.inactive')}</i>}
              </span>
              <small>{x.sub}</small>
            </div>
          ))
        )}
      </div>
      {edit && <TossRankEditor kind={kind} open onClose={close} onSaved={load} />}
    </section>
  );
}
