import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Download,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { Button, ListPage, SegmentedControl, Textarea, useToast } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { api, ApiError } from '../lib/api';
import { fmtDateTime } from '../lib/dateFormat';
import {
  LINKS,
  PERSONAS,
  QUESTIONS,
  ROLES,
  SECTIONS,
  node,
  qNo,
  walk,
  type FNode,
  type Persona,
  type QId,
} from './flowGraph';
import styles from './BusinessFlow.module.css';

const SPEED = 750;

/**
 * 이사 업무 흐름 — 알고리즘 흐름도(시작 → 갈림길 질문 → 처리 → 끝).
 * ① 접수(경로별) → ② 이사 구분·처리. 노드를 누르면 오른쪽에 설명·돈·확인할 질문.
 * 위의 고객 칩(페르소나)을 누르면 그 고객이 지나는 길을 차례로 밝혀 보여 준다.
 */
export default function BusinessFlow() {
  const { t } = useTranslation();
  // 흐름도 키는 데이터에서 만들어지므로 느슨한 t
  const tx = t as unknown as (k: string, o?: Record<string, unknown>) => string;
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<'questions' | 'roles'>('questions');
  const [persona, setPersona] = useState<Persona | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const refs = useRef(new Map<string, HTMLElement>());
  const wrapRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  /** 되돌아가는 연결선(콜백 → 상담원 접수 등록 등) — 노드 위치를 재서 그린다 */
  const [links, setLinks] = useState<{ from: string; to: string; d: string; end: string }[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const measure = () => {
      const c = chart.getBoundingClientRect();
      setSize({ w: chart.scrollWidth, h: chart.scrollHeight });
      setLinks(
        LINKS.flatMap((l) => {
          const a = refs.current.get(l.from)?.getBoundingClientRect();
          const b = refs.current.get(l.to)?.getBoundingClientRect();
          if (!a || !b) return [];
          const ay = a.top + a.height / 2 - c.top;
          const by = b.top + b.height / 2 - c.top;
          const left = b.left + b.width / 2 < a.left + a.width / 2;
          const sx = (left ? a.left : a.right) - c.left;
          const ex = (left ? b.right : b.left) - c.left;
          const dx = Math.max(48, Math.abs(ex - sx) * 0.35);
          const k = left ? -1 : 1;
          const d = `M ${sx} ${ay} C ${sx + k * dx} ${ay}, ${ex - k * dx} ${by}, ${ex} ${by}`;
          // 화살촉 — 대상 노드 옆면을 향해
          const end = left
            ? `${ex},${by} ${ex + 9},${by - 5} ${ex + 9},${by + 5}`
            : `${ex},${by} ${ex - 9},${by - 5} ${ex - 9},${by + 5}`;
          return [{ ...l, d, end }];
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(chart);
    return () => ro.disconnect();
  }, []);
  // 흐름도가 넓다 — 처음에는 가운데(시작 노드)가 보이게
  useEffect(() => {
    const w = wrapRef.current;
    if (w) w.scrollLeft = (w.scrollWidth - w.clientWidth) / 2;
  }, []);
  const toast = useToast();
  const { user } = useAuth();
  const [answers, setAnswers] = useState<Record<string, Answer[]>>({});

  useEffect(() => {
    api<Answer[]>('/flow-answers')
      .then((rows) => {
        const by: Record<string, Answer[]> = {};
        for (const r of rows) (by[r.qid] ??= []).push(r);
        setAnswers(by);
      })
      .catch(() => undefined);
  }, []);
  /** 답 달기·고치기·지우기 — 사람마다 따로(댓글처럼) */
  const act = useCallback<AnswerAct>(
    async (q, op, text, id) => {
      try {
        if (op === 'add') {
          const row = await api<Answer>(`/flow-answers/${q}`, {
            method: 'POST',
            body: JSON.stringify({ answer: text }),
          });
          setAnswers((prev) => ({ ...prev, [q]: [...(prev[q] ?? []), row] }));
          toast({ type: 'success', title: t('flow.answerSaved') });
        } else if (op === 'edit') {
          const row = await api<Answer>(`/flow-answers/c/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ answer: text }),
          });
          setAnswers((prev) => ({
            ...prev,
            [q]: (prev[q] ?? []).map((x) => (x.id === id ? row : x)),
          }));
          toast({ type: 'success', title: t('flow.answerSaved') });
        } else {
          await api(`/flow-answers/c/${id}`, { method: 'DELETE' });
          setAnswers((prev) => ({ ...prev, [q]: (prev[q] ?? []).filter((x) => x.id !== id) }));
          toast({ type: 'success', title: t('flow.answerDeleted') });
        }
        return true;
      } catch (e) {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });
        return false;
      }
    },
    [t, toast],
  );
  /** 답 모아 내보내기 — 클립보드에 복사하고 .txt로도 받는다 */
  const exportAnswers = async () => {
    const body = QUESTIONS.map((q) => {
      const list = answers[q] ?? [];
      const body = list.length
        ? list.map((a) => `- ${a.authorName ?? '-'}: ${a.answer}`).join('\n')
        : `- ${t('flow.noAnswer')}`;
      return `Q${qNo(q)}. ${tx(`flow.q.${q}`)}\n${body}`;
    }).join('\n\n');
    const text = `${t('flow.exportHead', { v0: fmtDateTime(new Date()) })}\n\n${body}\n`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* 복사가 막혀도 파일은 받는다 */
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t('flow.title')}-${t('flow.answersFile')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ type: 'success', title: t('flow.exported') });
  };
  const answered = QUESTIONS.filter((q) => answers[q]?.length).length;
  const nodeOfQ = (q: QId) => [...refs.current.keys()].find((k) => node(k).qs?.includes(q));

  const path = useMemo(() => (persona ? walk(persona) : []), [persona]);
  const shown = path.slice(0, step + 1);
  const visited = useMemo(() => new Set(shown.map((v) => v.id)), [shown]);
  const taken = useMemo(
    () => new Set(shown.filter((v) => v.branch).map((v) => `${v.id}:${v.branch}`)),
    [shown],
  );
  const current = persona ? path[step]?.id : null;
  /** 지금 따라간 길에서 지난 연결선 */
  const linkOn = (from: string, to: string) =>
    shown.some((v, i) => v.id === from && shown[i + 1]?.id === to);

  // 자동 재생
  useEffect(() => {
    if (!playing || !persona) return;
    if (step >= path.length - 1) {
      setPlaying(false);
      return;
    }
    const h = setTimeout(() => setStep((s) => s + 1), SPEED);
    return () => clearTimeout(h);
  }, [playing, persona, step, path.length]);

  // 지금 단계가 보이게 스크롤
  useEffect(() => {
    if (!current) return;
    refs.current
      .get(current)
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [current]);

  const start = (p: Persona) => {
    setSel(null);
    setPersona(p);
    setStep(0);
    setPlaying(true);
  };
  const stop = () => {
    setPersona(null);
    setPlaying(false);
  };

  const title = (id: string): string => tx(`flow.n.${id}.t`);

  /** 노드 하나 */
  const box = (n: FNode) => {
    const on = visited.has(n.id);
    const cls = [
      styles.node,
      styles[n.kind],
      n.role ? styles[n.role] : '',
      persona ? (on ? styles.onPath : styles.dim) : '',
      current === n.id ? styles.current : '',
      sel === n.id ? styles.sel : '',
    ].join(' ');
    const setRef = (el: HTMLElement | null) => {
      if (el) refs.current.set(n.id, el);
    };
    if (n.kind === 'start' || n.kind === 'end')
      return (
        <div ref={setRef} className={cls}>
          {n.kind === 'start' ? t('flow.n.start.t') : t('flow.endT')}
        </div>
      );
    if (n.kind === 'goto')
      return (
        <button
          ref={setRef}
          type="button"
          className={cls}
          onClick={() =>
            refs.current
              .get(n.target)
              ?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
          }
        >
          <CornerDownRight size={13} />
          {t('flow.gotoT', { v0: title(n.target) })}
        </button>
      );
    const money = tx(`flow.n.${n.id}.m`, { defaultValue: '' });
    return (
      <button
        ref={setRef}
        type="button"
        className={cls}
        onClick={() => setSel(sel === n.id ? null : n.id)}
      >
        {n.kind === 'dec' ? (
          <span className={styles.decTag}>
            <HelpCircle size={11} /> {n.role ? tx(`flow.role.${n.role}`) : t('flow.decision')}
          </span>
        ) : (
          n.role && <span className={styles.roleTag}>{tx(`flow.role.${n.role}`)}</span>
        )}
        <span className={styles.nodeTitle}>{title(n.id)}</span>
        {(!!money || !!n.qs?.length) && (
          <span className={styles.badges}>
            {money && (
              <span className={styles.money}>
                <Banknote size={11} /> {money}
              </span>
            )}
            {n.qs?.map((q) => (
              <span key={q} className={`${styles.q} ${answers[q]?.length ? styles.qDone : ''}`}>
                Q{qNo(q)}
              </span>
            ))}
          </span>
        )}
      </button>
    );
  };

  /** id부터 끝(또는 이어짐)까지 세로로 */
  const seq = (id: string): React.ReactNode => {
    const n = node(id);
    return (
      <div className={styles.seq}>
        {box(n)}
        {(n.kind === 'start' || n.kind === 'proc') && (
          <>
            <i
              className={`${styles.arrow} ${visited.has(n.next) && visited.has(n.id) ? styles.arrowOn : ''}`}
            />
            {seq(n.next)}
          </>
        )}
        {n.kind === 'dec' && (
          <>
            <i className={styles.stem} />
            <div className={styles.branches}>
              {n.branches.map((b) => {
                const on = taken.has(`${n.id}:${b.key}`);
                return (
                  <div key={b.key} className={`${styles.branch} ${on ? styles.taken : ''}`}>
                    <span className={styles.edge}>{tx(`flow.b.${b.key}`)}</span>
                    <i className={styles.arrow} />
                    {seq(b.to)}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  const selNode = sel ? node(sel) : null;

  return (
    <ListPage fit title={t('flow.title')} subtitle={t('flow.sub')}>
      <div className={styles.personas}>
        <span className={styles.pLabel}>{t('flow.personaLabel')}</span>
        {PERSONAS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`${styles.pChip} ${persona?.id === p.id ? styles.pOn : ''}`}
            onClick={() => (persona?.id === p.id ? stop() : start(p))}
          >
            {tx(`flow.p.${p.id}.t`)}
          </button>
        ))}
      </div>
      <div className={styles.body}>
        <div ref={wrapRef} className={styles.chartWrap}>
          <div ref={chartRef} className={styles.chart}>
            <svg className={styles.links} width={size.w} height={size.h} aria-hidden>
              {links.map((l) => {
                const on = linkOn(l.from, l.to);
                return (
                  <g
                    key={l.from}
                    className={`${styles.link} ${on ? styles.linkOn : ''} ${persona && !on ? styles.linkDim : ''}`}
                  >
                    <path d={l.d} />
                    <polygon points={l.end} />
                  </g>
                );
              })}
            </svg>
            {SECTIONS.map((s, i) => (
              <section key={s.id} className={styles.section}>
                <h3 className={styles.secHead}>
                  <span>{i + 1}</span> {tx(`flow.sec.${s.id}`)}
                </h3>
                {seq(s.root)}
              </section>
            ))}
          </div>
        </div>

        <aside className={styles.side}>
          {persona ? (
            <div className={styles.detail}>
              <div className={styles.runHead}>
                <b>{tx(`flow.p.${persona.id}.t`)}</b>
                <button type="button" aria-label={t('flow.close')} onClick={stop}>
                  <X size={14} />
                </button>
              </div>
              <p className={styles.muted}>{tx(`flow.p.${persona.id}.d`)}</p>
              <div className={styles.controls}>
                <button
                  type="button"
                  aria-label={t('flow.prev')}
                  disabled={step === 0}
                  onClick={() => {
                    setPlaying(false);
                    setStep((s) => Math.max(0, s - 1));
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                {playing ? (
                  <button type="button" onClick={() => setPlaying(false)}>
                    <Pause size={13} /> {t('flow.pause')}
                  </button>
                ) : step >= path.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStep(0);
                      setPlaying(true);
                    }}
                  >
                    <RotateCcw size={13} /> {t('flow.replay')}
                  </button>
                ) : (
                  <button type="button" onClick={() => setPlaying(true)}>
                    <Play size={13} /> {t('flow.play')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t('flow.next')}
                  disabled={step >= path.length - 1}
                  onClick={() => {
                    setPlaying(false);
                    setStep((s) => Math.min(path.length - 1, s + 1));
                  }}
                >
                  <ChevronRight size={14} />
                </button>
                <span className={styles.stepNo}>
                  {step + 1} / {path.length}
                </span>
              </div>
              <ol className={styles.trace}>
                {shown.map((v, i) => {
                  const n = node(v.id);
                  const label =
                    n.kind === 'start'
                      ? t('flow.n.start.t')
                      : n.kind === 'end'
                        ? t('flow.endT')
                        : n.kind === 'goto'
                          ? t('flow.gotoT', { v0: title(n.target) })
                          : title(n.id);
                  return (
                    <li key={i} className={i === step ? styles.traceOn : ''}>
                      <button
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setStep(i);
                        }}
                      >
                        <span className={styles.traceNo}>{i + 1}</span>
                        <span>
                          {label}
                          {v.branch && (
                            <b className={styles.traceAns}>→ {tx(`flow.b.${v.branch}`)}</b>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : selNode && selNode.kind !== 'goto' ? (
            <div className={styles.detail}>
              {selNode.role && (
                <span className={`${styles.roleTag} ${styles[selNode.role]} ${styles.roleChip}`}>
                  {tx(`flow.role.${selNode.role}`)}
                </span>
              )}
              <h3>{title(selNode.id)}</h3>
              <p>{tx(`flow.n.${selNode.id}.d`, { defaultValue: '' })}</p>
              {selNode.kind === 'dec' && (
                <ul className={styles.ansList}>
                  {selNode.branches.map((b) => (
                    <li key={b.key}>
                      <b>{tx(`flow.b.${b.key}`)}</b> → {title(b.to)}
                    </li>
                  ))}
                </ul>
              )}
              {tx(`flow.n.${selNode.id}.m`, { defaultValue: '' }) && (
                <p className={styles.moneyLine}>
                  <Banknote size={14} /> {tx(`flow.n.${selNode.id}.m`)}
                </p>
              )}
              <h4>{t('flow.related')}</h4>
              {selNode.qs?.length ? (
                <ol className={styles.qList}>
                  {selNode.qs.map((q) => (
                    <QItem key={q} q={q} answers={answers[q]} me={user?.userId} onAct={act} />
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
                <>
                  <div className={styles.exportBar}>
                    <span>{t('flow.answeredN', { v0: answered, v1: QUESTIONS.length })}</span>
                    <Button size="sm" variant="outline" onClick={() => void exportAnswers()}>
                      <Download size={13} /> {t('flow.export')}
                    </Button>
                  </div>
                  <ol className={styles.qList}>
                    {QUESTIONS.map((q) => (
                      <QItem
                        key={q}
                        q={q}
                        answers={answers[q]}
                        me={user?.userId}
                        onAct={act}
                        onJump={() => {
                          const id = nodeOfQ(q);
                          if (id) setSel(id);
                        }}
                      />
                    ))}
                  </ol>
                </>
              ) : (
                <ul className={styles.roleList}>
                  {ROLES.map((r) => (
                    <li key={r}>
                      <span className={`${styles.roleTag} ${styles[r]} ${styles.roleChip}`}>
                        {tx(`flow.role.${r}`)}
                      </span>
                      <span>{tx(`flow.roleDesc.${r}`)}</span>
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

interface Answer {
  id: string;
  qid: string;
  answer: string;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
}
type AnswerAct = (
  q: QId,
  op: 'add' | 'edit' | 'delete',
  text: string,
  id?: string,
) => Promise<boolean>;

/** 질문 하나 + 사람마다 단 답(댓글처럼) + 내 답 달기 */
function QItem({
  q,
  answers = [],
  me,
  onAct,
  onJump,
}: {
  q: QId;
  answers?: Answer[];
  me?: string;
  onAct: AnswerAct;
  onJump?: () => void;
}) {
  const { t } = useTranslation();
  // 흐름도 키는 데이터에서 만들어지므로 느슨한 t
  const tx = t as unknown as (k: string, o?: Record<string, unknown>) => string;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const run = async (op: 'add' | 'edit' | 'delete', body: string, id?: string) => {
    setBusy(true);
    const ok = await onAct(q, op, body, id);
    setBusy(false);
    return ok;
  };
  const add = async () => {
    if (!text.trim()) return;
    if (await run('add', text)) setText('');
  };
  return (
    <li className={styles.qa}>
      <div className={styles.qaHead}>
        {onJump ? (
          <button type="button" className={styles.qNo} onClick={onJump}>
            Q{qNo(q)}
          </button>
        ) : (
          <span className={styles.qNo}>Q{qNo(q)}</span>
        )}
        <span>{tx(`flow.q.${q}`)}</span>
      </div>
      {answers.length > 0 && (
        <ul className={styles.cmts}>
          {answers.map((a) => {
            const mine = !!me && a.authorId === me;
            const edited = a.updatedAt !== a.createdAt;
            return (
              <li key={a.id} className={styles.cmt}>
                <div className={styles.cmtHead}>
                  <b>{a.authorName ?? '-'}</b>
                  <span>
                    {fmtDateTime(a.createdAt)}
                    {edited ? ` · ${t('flow.edited')}` : ''}
                  </span>
                  {mine && editId !== a.id && (
                    <span className={styles.cmtActs}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditId(a.id);
                          setEditText(a.answer);
                        }}
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run('delete', '', a.id)}
                      >
                        {t('common.delete')}
                      </button>
                    </span>
                  )}
                </div>
                {editId === a.id ? (
                  <div className={styles.cmtEdit}>
                    <Textarea
                      value={editText}
                      rows={2}
                      disabled={busy}
                      onChange={(e) => setEditText(e.target.value)}
                    />
                    <div className={styles.cmtBtns}>
                      <Button size="sm" variant="outline" onClick={() => setEditId(null)}>
                        {t('common.cancel')}
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || !editText.trim()}
                        onClick={async () => {
                          if (await run('edit', editText, a.id)) setEditId(null);
                        }}
                      >
                        {t('common.save')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className={styles.cmtBody}>{a.answer}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.cmtNew}>
        <Textarea
          value={text}
          rows={2}
          placeholder={t('flow.answerPh')}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void add();
          }}
        />
        <div className={styles.cmtBtns}>
          <Button size="sm" disabled={busy || !text.trim()} onClick={() => void add()}>
            {t('flow.addAnswer')}
          </Button>
        </div>
      </div>
    </li>
  );
}
