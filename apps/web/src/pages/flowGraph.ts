/**
 * 이사 업무 흐름 — 알고리즘 흐름도 데이터.
 * 노드: start(시작) · proc(처리) · dec(갈림길 질문) · goto(다른 곳으로 이어짐) · end(끝).
 * 글은 i18n 'flow.n.<id>'(제목 t·설명 d·돈 m), 갈림길 답은 'flow.b.<key>'.
 * 페르소나는 갈림길마다 고를 답을 정해 두고, 흐름을 처음부터 따라가며 지나는 노드를 차례로 보여 준다.
 */
export type Role =
  | 'customer'
  | 'cs'
  | 'staff'
  | 'director'
  | 'hqPlanner'
  | 'branch'
  | 'direct'
  | 'corp'
  | 'system';

export type QId =
  | 'online'
  | 'aiCallback'
  | 'plannerPick'
  | 'directVsBranch'
  | 'directTeam'
  | 'balance'
  | 'feeTable'
  | 'rankTimeout'
  | 'rankUnit'
  | 'genDeposit'
  | 'genReject'
  | 'tossFeeAmount'
  | 'rejectAfter'
  | 'complaint'
  | 'allianceRegion'
  | 'allianceSettle'
  | 'exclusiveOverflow'
  | 'corpPick';

interface Base {
  id: string;
  role?: Role;
  qs?: QId[];
}
export type FNode =
  | (Base & { kind: 'start'; next: string })
  | (Base & { kind: 'proc'; next: string })
  | (Base & { kind: 'dec'; branches: { key: string; to: string }[] })
  | (Base & { kind: 'goto'; target: string })
  | (Base & { kind: 'end' });

const N: FNode[] = [
  // ── 1. 접수 ──
  { id: 'start', kind: 'start', next: 'dSource' },
  {
    id: 'dSource',
    kind: 'dec',
    branches: [
      { key: 'web', to: 'webForm' },
      { key: 'chat', to: 'chatTalk' },
      { key: 'ai', to: 'aiCall' },
      { key: 'phone', to: 'phCall' },
      { key: 'self', to: 'selfReg' },
    ],
  },
  { id: 'webForm', kind: 'proc', role: 'customer', next: 'webLead', qs: ['online'] },
  { id: 'webLead', kind: 'proc', role: 'system', next: 'gWeb' },
  { id: 'gWeb', kind: 'goto', target: 'classify' },

  // 홈페이지 챗봇 — 대화는 바로 저장, 접수하기를 누르면 접수 / 연락처만 남기고 나가면 30분 뒤 콜백
  { id: 'chatTalk', kind: 'proc', role: 'customer', next: 'dChatDone' },
  {
    id: 'dChatDone',
    kind: 'dec',
    role: 'customer',
    branches: [
      { key: 'submit', to: 'chatLead' },
      { key: 'leaveContact', to: 'chatPend' },
      { key: 'leaveAnon', to: 'chatAnon' },
    ],
  },
  { id: 'chatLead', kind: 'proc', role: 'system', next: 'gChat', qs: ['online'] },
  { id: 'gChat', kind: 'goto', target: 'classify' },
  { id: 'chatPend', kind: 'proc', role: 'system', next: 'chatCb', qs: ['aiCallback'] },
  { id: 'chatCb', kind: 'proc', role: 'cs', next: 'gChatCb' },
  { id: 'gChatCb', kind: 'goto', target: 'csIntake' },
  { id: 'chatAnon', kind: 'proc', role: 'system', next: 'endChat' },
  { id: 'endChat', kind: 'end' },

  { id: 'aiCall', kind: 'proc', role: 'system', next: 'dAiInfo' },
  {
    id: 'dAiInfo',
    kind: 'dec',
    branches: [
      { key: 'yes', to: 'aiLead' },
      { key: 'aiEtc', to: 'aiCallback' },
    ],
  },
  { id: 'aiLead', kind: 'proc', role: 'system', next: 'gAi', qs: ['online'] },
  { id: 'gAi', kind: 'goto', target: 'classify' },
  { id: 'aiCallback', kind: 'proc', role: 'system', next: 'aiCb', qs: ['aiCallback'] },
  { id: 'aiCb', kind: 'proc', role: 'cs', next: 'gAiCb' },
  { id: 'gAiCb', kind: 'goto', target: 'csIntake' },

  { id: 'phCall', kind: 'proc', role: 'customer', next: 'dAgent' },
  {
    id: 'dAgent',
    kind: 'dec',
    branches: [
      { key: 'yes', to: 'csTalk' },
      { key: 'no', to: 'phMissed' },
    ],
  },
  { id: 'csTalk', kind: 'proc', role: 'cs', next: 'csIntake' },
  { id: 'csIntake', kind: 'proc', role: 'cs', next: 'gPh' },
  { id: 'gPh', kind: 'goto', target: 'classify' },
  { id: 'phMissed', kind: 'proc', role: 'system', next: 'phCb' },
  { id: 'phCb', kind: 'proc', role: 'cs', next: 'gPhCb' },
  { id: 'gPhCb', kind: 'goto', target: 'csIntake' },

  { id: 'selfReg', kind: 'proc', role: 'staff', next: 'gSelf' },
  { id: 'gSelf', kind: 'goto', target: 'classify' },

  // ── 2. 이사 구분 ──
  {
    id: 'classify',
    kind: 'dec',
    branches: [
      { key: 'personal', to: 'dRegion' },
      { key: 'alliance', to: 'alCond' },
      { key: 'exclusive', to: 'exCond' },
      { key: 'corp', to: 'coQuote' },
    ],
  },
  {
    id: 'dRegion',
    kind: 'dec',
    branches: [
      { key: 'metro', to: 'dWeekend' },
      { key: 'local', to: 'locToss' },
    ],
  },
  {
    id: 'dWeekend',
    kind: 'dec',
    branches: [
      { key: 'weekday', to: 'dVip' },
      { key: 'weekend', to: 'wkAuto' },
    ],
  },
  { id: 'wkAuto', kind: 'proc', role: 'system', next: 'gWk', qs: ['plannerPick'] },
  { id: 'gWk', kind: 'goto', target: 'vipVisit' },
  {
    id: 'dVip',
    kind: 'dec',
    role: 'director',
    branches: [
      { key: 'vip', to: 'vipPlanner' },
      { key: 'gen', to: 'genAssign' },
    ],
  },
  { id: 'vipPlanner', kind: 'proc', role: 'director', next: 'vipVisit', qs: ['plannerPick'] },
  { id: 'vipVisit', kind: 'proc', role: 'hqPlanner', next: 'vipDeposit' },
  { id: 'vipDeposit', kind: 'proc', role: 'customer', next: 'dWho' },
  {
    id: 'dWho',
    kind: 'dec',
    role: 'director',
    qs: ['directVsBranch'],
    branches: [
      { key: 'toBranch', to: 'vipToss' },
      { key: 'toDirect', to: 'vipDirect' },
    ],
  },
  { id: 'vipToss', kind: 'proc', role: 'director', next: 'vipFinish', qs: ['rankUnit'] },
  { id: 'vipFinish', kind: 'proc', role: 'branch', next: 'vipFee', qs: ['balance'] },
  { id: 'vipFee', kind: 'proc', role: 'branch', next: 'endVip', qs: ['feeTable'] },
  { id: 'endVip', kind: 'end' },
  { id: 'vipDirect', kind: 'proc', role: 'direct', next: 'endVipD', qs: ['directTeam'] },
  { id: 'endVipD', kind: 'end' },

  {
    id: 'genAssign',
    kind: 'proc',
    role: 'director',
    next: 'genBranch',
    qs: ['rankTimeout', 'rankUnit'],
  },
  { id: 'genBranch', kind: 'proc', role: 'branch', next: 'genFee', qs: ['genDeposit'] },
  { id: 'genFee', kind: 'proc', role: 'branch', next: 'endGen', qs: ['genReject'] },
  { id: 'endGen', kind: 'end' },

  { id: 'locToss', kind: 'proc', role: 'system', next: 'dReject', qs: ['tossFeeAmount'] },
  {
    id: 'dReject',
    kind: 'dec',
    role: 'branch',
    qs: ['rejectAfter'],
    branches: [
      { key: 'accept', to: 'locVisit' },
      { key: 'reject', to: 'locRe' },
    ],
  },
  { id: 'locRe', kind: 'proc', role: 'cs', next: 'gLoc' },
  { id: 'gLoc', kind: 'goto', target: 'dReject' },
  { id: 'locVisit', kind: 'proc', role: 'branch', next: 'locMove' },
  { id: 'locMove', kind: 'proc', role: 'branch', next: 'locHappy' },
  { id: 'locHappy', kind: 'proc', role: 'cs', next: 'endLoc', qs: ['complaint'] },
  { id: 'endLoc', kind: 'end' },

  { id: 'alCond', kind: 'proc', role: 'cs', next: 'alVisit' },
  { id: 'alVisit', kind: 'proc', role: 'hqPlanner', next: 'alMove', qs: ['allianceRegion'] },
  { id: 'alMove', kind: 'proc', role: 'branch', next: 'endAl', qs: ['allianceSettle'] },
  { id: 'endAl', kind: 'end' },

  { id: 'exCond', kind: 'proc', role: 'cs', next: 'exVisit' },
  { id: 'exVisit', kind: 'proc', role: 'hqPlanner', next: 'exMove', qs: ['allianceRegion'] },
  {
    id: 'exMove',
    kind: 'proc',
    role: 'direct',
    next: 'endEx',
    qs: ['directTeam', 'exclusiveOverflow'],
  },
  { id: 'endEx', kind: 'end' },

  { id: 'coQuote', kind: 'proc', role: 'corp', next: 'coMove' },
  { id: 'coMove', kind: 'proc', role: 'direct', next: 'endCo', qs: ['corpPick'] },
  { id: 'endCo', kind: 'end' },
];

export const NODES = new Map(N.map((n) => [n.id, n]));
export const node = (id: string) => NODES.get(id)!;
/** 흐름도 구역 — 각 구역의 첫 노드부터 그린다 */
export const SECTIONS = [
  { id: 'intake', root: 'start' },
  { id: 'classify', root: 'classify' },
] as const;

/** 구역 안에서 되돌아가는 연결(콜백 → 상담원 접수 등록, 반려 → 다시 넘기기 등) — 흐름도에 선으로 그린다 */
function reach(root: string): Set<string> {
  const out = new Set<string>();
  const go = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    const n = node(id);
    if (n.kind === 'start' || n.kind === 'proc') go(n.next);
    else if (n.kind === 'dec') n.branches.forEach((b) => go(b.to));
  };
  go(root);
  return out;
}
export const LINKS: { from: string; to: string }[] = SECTIONS.flatMap((sec) => {
  const ids = reach(sec.root);
  return [...ids].flatMap((id) => {
    const n = node(id);
    return n.kind === 'goto' && ids.has(n.target) ? [{ from: id, to: n.target }] : [];
  });
});

/** 페르소나 — 갈림길마다 고를 답. 같은 갈림길을 두 번 지나면(반려 후 재배정) 배열 순서대로 */
export interface Persona {
  id: string;
  choices: Record<string, string | string[]>;
}
export const PERSONAS: Persona[] = [
  {
    id: 'webVip',
    choices: {
      dSource: 'web',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekday',
      dVip: 'vip',
      dWho: 'toBranch',
    },
  },
  {
    id: 'aiEtcGen',
    choices: {
      dSource: 'ai',
      dAiInfo: 'aiEtc',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekday',
      dVip: 'gen',
    },
  },
  {
    id: 'aiWeekend',
    choices: {
      dSource: 'ai',
      dAiInfo: 'yes',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekend',
      dWho: 'toDirect',
    },
  },
  {
    id: 'phoneLocal',
    choices: {
      dSource: 'phone',
      dAgent: 'yes',
      classify: 'personal',
      dRegion: 'local',
      dReject: ['reject', 'accept'],
    },
  },
  {
    id: 'busyAlliance',
    choices: { dSource: 'phone', dAgent: 'no', classify: 'alliance' },
  },
  {
    id: 'chatSubmit',
    choices: {
      dSource: 'chat',
      dChatDone: 'submit',
      classify: 'personal',
      dRegion: 'local',
      dReject: 'accept',
    },
  },
  {
    id: 'chatLeave',
    choices: {
      dSource: 'chat',
      dChatDone: 'leaveContact',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekday',
      dVip: 'gen',
    },
  },
  { id: 'chatAnon', choices: { dSource: 'chat', dChatDone: 'leaveAnon' } },
  {
    id: 'missedVipDirect',
    choices: {
      dSource: 'phone',
      dAgent: 'no',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekday',
      dVip: 'vip',
      dWho: 'toDirect',
    },
  },
  {
    id: 'phoneGen',
    choices: {
      dSource: 'phone',
      dAgent: 'yes',
      classify: 'personal',
      dRegion: 'metro',
      dWeekend: 'weekday',
      dVip: 'gen',
    },
  },
  {
    id: 'aiLocalReject2',
    choices: {
      dSource: 'ai',
      dAiInfo: 'aiEtc',
      classify: 'personal',
      dRegion: 'local',
      dReject: ['reject', 'reject', 'accept'],
    },
  },
  { id: 'selfExclusive', choices: { dSource: 'self', classify: 'exclusive' } },
  { id: 'corpOffice', choices: { dSource: 'self', classify: 'corp' } },
];

export interface Visit {
  id: string;
  /** 갈림길에서 고른 답 */
  branch?: string;
}
/** 페르소나대로 처음부터 따라간다 — 지나는 노드 순서(갈림길은 고른 답과 함께) */
export function walk(p: Persona): Visit[] {
  const out: Visit[] = [];
  const seen: Record<string, number> = {};
  let id: string | null = 'start';
  for (let guard = 0; id && guard < 80; guard++) {
    const n = node(id);
    if (n.kind === 'dec') {
      const c = p.choices[n.id];
      const k = seen[n.id] ?? 0;
      seen[n.id] = k + 1;
      const key = Array.isArray(c) ? c[Math.min(k, c.length - 1)] : c;
      const b = n.branches.find((x) => x.key === key) ?? n.branches[0];
      out.push({ id: n.id, branch: b.key });
      id = b.to;
    } else {
      out.push({ id: n.id });
      id = n.kind === 'goto' ? n.target : n.kind === 'end' ? null : n.next;
    }
  }
  return out;
}

/** 질문 번호 — 흐름도 순서대로 처음 나온 차례 */
export const QUESTIONS: QId[] = [...new Set(N.flatMap((n) => n.qs ?? []))];
export const qNo = (q: QId) => QUESTIONS.indexOf(q) + 1;
export const ROLES: Role[] = [
  'customer',
  'cs',
  'staff',
  'director',
  'hqPlanner',
  'branch',
  'direct',
  'corp',
  'system',
];
