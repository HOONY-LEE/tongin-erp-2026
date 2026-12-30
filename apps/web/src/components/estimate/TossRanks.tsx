import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Map as MapIcon } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { Button, Spinner, useToast } from '../ui';
import { TossRankEditor, type RankKind } from './TossRankEditor';
import styles from './TossRanks.module.css';

interface RankItem {
  id: string;
  name: string;
  sub: string | null;
  inactive?: boolean;
  rank: number;
}

/** 설정 > 배분 순위 — 가맹점 순위와 본사 플래너 순위를 나란히 보고 고친다 */
export function TossRanks({ onLeave }: { onLeave?: () => void }) {
  return (
    <div className={styles.ranks}>
      <RankCard kind="BRANCH" onLeave={onLeave} />
      <RankCard kind="PLANNER" onLeave={onLeave} />
    </div>
  );
}

function RankCard({ kind, onLeave }: { kind: RankKind; onLeave?: () => void }) {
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
            onClick={() => {
              onLeave?.();
              navigate(kind === 'BRANCH' ? '/branch-territory' : '/branch-territory?kind=rank');
            }}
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
