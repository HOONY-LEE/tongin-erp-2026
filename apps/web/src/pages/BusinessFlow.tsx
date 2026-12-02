import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Banknote, HelpCircle } from 'lucide-react';
import { ListPage, SegmentedControl } from '../components/ui';
import flowNs from '../i18n/ns/flow';
import styles from './BusinessFlow.module.css';

/**
 * 이사 업무 흐름 — 들은 내용을 흐름도로 정리한 초안(대표님 확인용).
 * 단계를 누르면 오른쪽에 설명·돈 흐름·확인할 질문이 나온다. 글은 모두 i18n 'flow'.
 */
type Role = 'customer' | 'cs' | 'director' | 'hqPlanner' | 'branch' | 'direct' | 'corp' | 'system';
type StepId = keyof typeof flowNs.ko.s;
type QId = keyof typeof flowNs.ko.q;
type LaneId = 'vip' | 'gen' | 'local' | 'alliance' | 'exclusive' | 'corp';
interface Step {
  id: StepId;
  role: Role;
  /** 마름모처럼 갈림길 */
  decision?: boolean;
  qs?: QId[];
}
interface Lane {
  id: LaneId;
  steps: Step[];
}

const ROLES: Role[] = [
  'customer',
  'cs',
  'director',
  'hqPlanner',
  'branch',
  'direct',
  'corp',
  'system',
];

const COMMON: Step[] = [
  { id: 'inquiry', role: 'customer' },
  { id: 'intake', role: 'cs', qs: ['online'] },
  { id: 'classify', role: 'cs', decision: true },
];
const DIRECTOR: Step = {
  id: 'director',
  role: 'director',
  decision: true,
  qs: ['genFlow'],
};
const METRO: Lane[] = [
  {
    id: 'vip',
    steps: [
      { id: 'vipPlanner', role: 'director', qs: ['plannerPick'] },
      { id: 'vipVisit', role: 'hqPlanner' },
      { id: 'vipDeposit', role: 'customer' },
      {
        id: 'vipToss',
        role: 'director',
        qs: ['directVsBranch', 'directTeam', 'closureSoon', 'rankUnit'],
      },
      { id: 'vipFinish', role: 'branch', qs: ['balance'] },
      { id: 'vipFee', role: 'branch', qs: ['feeTable', 'brandFee'] },
    ],
  },
  {
    id: 'gen',
    steps: [
      {
        id: 'genAssign',
        role: 'system',
        qs: ['genFlow', 'rankTimeout', 'rankUnit', 'closureSoon'],
      },
      { id: 'genBranch', role: 'branch', qs: ['genDeposit'] },
      { id: 'genFee', role: 'branch', qs: ['genReject', 'feeBilling'] },
    ],
  },
];
const OTHERS: Lane[] = [
  {
    id: 'local',
    steps: [
      { id: 'locToss', role: 'cs', qs: ['tossFeeAmount', 'closureSoon'] },
      { id: 'locReject', role: 'branch', decision: true, qs: ['rejectAfter'] },
      { id: 'locVisit', role: 'branch' },
      { id: 'locMove', role: 'branch' },
      { id: 'locHappy', role: 'cs', qs: ['complaint', 'feeBilling'] },
    ],
  },
  {
    id: 'alliance',
    steps: [
      { id: 'alCond', role: 'cs' },
      { id: 'alVisit', role: 'hqPlanner', qs: ['allianceRegion'] },
      { id: 'alMove', role: 'branch', qs: ['allianceSettle'] },
    ],
  },
  {
    id: 'exclusive',
    steps: [
      { id: 'exCond', role: 'cs' },
      { id: 'exVisit', role: 'hqPlanner', qs: ['allianceRegion'] },
      { id: 'exMove', role: 'direct', qs: ['directTeam', 'exclusiveOverflow'] },
    ],
  },
  {
    id: 'corp',
    steps: [
      { id: 'coQuote', role: 'corp' },
      { id: 'coMove', role: 'direct', qs: ['corpPick'] },
    ],
  },
];

const ALL_STEPS: Step[] = [
  ...COMMON,
  DIRECTOR,
  ...METRO.flatMap((l) => l.steps),
  ...OTHERS.flatMap((l) => l.steps),
];
/** 질문 번호 — 흐름도 순서대로 처음 나온 차례 */
const QUESTIONS: QId[] = [...new Set(ALL_STEPS.flatMap((s) => s.qs ?? []))];
const qNo = (q: QId) => QUESTIONS.indexOf(q) + 1;

export default function BusinessFlow() {
  const { t } = useTranslation();
  const [sel, setSel] = useState<StepId | null>(null);
  const [tab, setTab] = useState<'questions' | 'roles'>('questions');
  const step = useMemo(() => ALL_STEPS.find((s) => s.id === sel) ?? null, [sel]);
  /** 질문 → 그 질문이 붙은 첫 단계 */
  const stepOfQ = (q: QId) => ALL_STEPS.find((s) => s.qs?.includes(q))?.id ?? null;

  const node = (s: Step) => {
    const money = t(`flow.s.${s.id}.m`);
    return (
      <button
        key={s.id}
        type="button"
        className={`${styles.node} ${styles[s.role]} ${s.decision ? styles.decision : ''} ${
          sel === s.id ? styles.on : ''
        }`}
        onClick={() => setSel(sel === s.id ? null : s.id)}
      >
        <span className={styles.roleTag}>{t(`flow.role.${s.role}`)}</span>
        <span className={styles.nodeTitle}>{t(`flow.s.${s.id}.t`)}</span>
        {(!!money || !!s.qs?.length) && (
          <span className={styles.badges}>
            {money && (
              <span className={styles.money}>
                <Banknote size={11} /> {money}
              </span>
            )}
            {s.qs?.map((q) => (
              <span key={q} className={styles.q}>
                ?{qNo(q)}
              </span>
            ))}
          </span>
        )}
      </button>
    );
  };
  const column = (steps: Step[]) => (
    <div className={styles.col}>
      {steps.map((s, i) => (
        <div key={s.id} className={styles.cell}>
          {i > 0 && <i className={styles.arrow} />}
          {node(s)}
        </div>
      ))}
    </div>
  );
  const lane = (l: Lane) => (
    <div key={l.id} className={styles.lane}>
      <div className={styles.laneHead}>
        <b>{t(`flow.lane.${l.id}`)}</b>
        {l.id === 'local' && <span>{t('flow.lane.localNote')}</span>}
      </div>
      {column(l.steps)}
    </div>
  );

  return (
    <ListPage fit title={t('flow.title')} subtitle={t('flow.sub')}>
      <div className={styles.body}>
        <div className={styles.chartWrap}>
          <div className={styles.chart}>
            <span className={styles.draft}>{t('flow.draft')}</span>
            <div className={styles.common}>{column(COMMON)}</div>
            <div className={styles.lanes}>
              <div className={`${styles.lane} ${styles.metro}`}>
                <div className={styles.laneHead}>
                  <b>{t('flow.lane.metro')}</b>
                  <span>{t('flow.lane.metroNote')}</span>
                </div>
                <div className={styles.col}>{node(DIRECTOR)}</div>
                <div className={`${styles.lanes} ${styles.sub}`}>{METRO.map(lane)}</div>
              </div>
              {OTHERS.map(lane)}
            </div>
          </div>
        </div>

        <aside className={styles.side}>
          {step ? (
            <div className={styles.detail}>
              <span className={`${styles.roleTag} ${styles[step.role]} ${styles.roleChip}`}>
                {t(`flow.role.${step.role}`)}
              </span>
              <h3>{t(`flow.s.${step.id}.t`)}</h3>
              <p>{t(`flow.s.${step.id}.d`)}</p>
              {t(`flow.s.${step.id}.m`) && (
                <p className={styles.moneyLine}>
                  <Banknote size={14} /> {t(`flow.s.${step.id}.m`)}
                </p>
              )}
              <h4>{t('flow.related')}</h4>
              {step.qs?.length ? (
                <ol className={styles.qList}>
                  {step.qs.map((q) => (
                    <li key={q}>
                      <span className={styles.qNo}>?{qNo(q)}</span>
                      <span>{t(`flow.q.${q}`)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className={styles.muted}>{t('flow.noQuestion')}</p>
              )}
              <button type="button" className={styles.back} onClick={() => setSel(null)}>
                {t('flow.allQuestions')}
              </button>
            </div>
          ) : (
            <>
              <SegmentedControl
                value={tab}
                onChange={(v) => setTab(v as 'questions' | 'roles')}
                options={[
                  { value: 'questions', label: `${t('flow.questions')} ${QUESTIONS.length}` },
                  { value: 'roles', label: t('flow.roles') },
                ]}
              />
              <p className={styles.muted}>{t('flow.pick')}</p>
              {tab === 'questions' ? (
                <ol className={styles.qList}>
                  {QUESTIONS.map((q) => (
                    <li key={q}>
                      <button type="button" onClick={() => setSel(stepOfQ(q))}>
                        <span className={styles.qNo}>
                          <HelpCircle size={11} />
                          {qNo(q)}
                        </span>
                        <span>{t(`flow.q.${q}`)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <ul className={styles.roleList}>
                  {ROLES.map((r) => (
                    <li key={r}>
                      <span className={`${styles.roleTag} ${styles[r]} ${styles.roleChip}`}>
                        {t(`flow.role.${r}`)}
                      </span>
                      <span>{t(`flow.roleDesc.${r}`)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      </div>
    </ListPage>
  );
}
