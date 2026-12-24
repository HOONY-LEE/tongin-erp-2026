// 배정 규칙 — 본사로 들어온 새 접수를 언제 자동으로 누구에게 줄지, 견적·작업 토스를 어떻게 할지. 화면·서버 공용.
import { KR_HOLIDAYS } from './hr';

/**
 * 자동 배정 후보를 찾는 곳(우선순위 순서대로 본다).
 * AREA_PLANNER 출발지 지역 순위표의 플래너 · HQ_PLANNER 본사 플래너 순위표 ·
 * AREA_BRANCH 출발지 지역 순위표의 가맹점 · TERRITORY_BRANCH 출발지 담당 지점(담당 영역) ·
 * NEAREST_BRANCH 출발지에서 가까운 가맹점
 */
export type AssignSource =
  | 'AREA_PLANNER'
  | 'HQ_PLANNER'
  | 'AREA_BRANCH'
  | 'TERRITORY_BRANCH'
  | 'NEAREST_BRANCH';
export const ASSIGN_SOURCES: readonly AssignSource[] = [
  'AREA_PLANNER',
  'HQ_PLANNER',
  'AREA_BRANCH',
  'TERRITORY_BRANCH',
  'NEAREST_BRANCH',
];
/** 플래너에게 주는 후보인가(아니면 가맹점에 견적 토스) */
export const isPlannerSource = (s: AssignSource) => s === 'AREA_PLANNER' || s === 'HQ_PLANNER';

/** 자동 배정하는 시간(한국 시간). to는 '24:00'까지 */
export interface AssignSlot {
  from: string;
  to: string;
}
export type AssignDayKey = 'weekday' | 'saturday' | 'sunday';
export const ASSIGN_DAYS: readonly AssignDayKey[] = ['weekday', 'saturday', 'sunday'];

/** 출발지(수도권·지방)마다의 규칙 — 자동 시간 밖에는 사람이 직접(견적·작업 토스 메뉴) */
export interface AssignTargetRule {
  auto: Record<AssignDayKey, AssignSlot[]>;
  order: AssignSource[];
}

export type TossTab = 'planner' | 'rank' | 'near';

export interface AssignRuleData {
  /** 수도권(서울·경기·인천) 출발지 */
  capital: AssignTargetRule;
  /** 지방 출발지 */
  local: AssignTargetRule;
  /** 오늘 종일 휴가(승인)인 플래너는 건너뛴다 */
  skipLeave: boolean;
  /** 견적 토스 창의 탭 순서(첫 탭이 처음 열림) */
  consultTabs: TossTab[];
  /** 작업 토스 창의 탭 순서 */
  estimateTabs: Exclude<TossTab, 'planner'>[];
  /** 작업 토스는 계약금이 들어온 뒤에만 */
  estimateNeedsDeposit: boolean;
  /** 가맹점이 견적 토스를 받은 뒤 반려할 수 있는 시간(시간). null이면 제한 없음 */
  rejectHours: number | null;
}

const ALL_DAY: AssignSlot[] = [{ from: '00:00', to: '24:00' }];

/** 기본값 — 지금까지 운영과 같다: 수도권은 토·일·공휴일 하루 종일 자동(지역 플래너 → 본사 플래너), 그 밖은 모두 사람이 */
export const ASSIGN_RULE_DEFAULT: AssignRuleData = {
  capital: {
    auto: { weekday: [], saturday: ALL_DAY, sunday: ALL_DAY },
    order: ['AREA_PLANNER', 'HQ_PLANNER'],
  },
  local: {
    auto: { weekday: [], saturday: [], sunday: [] },
    order: ['AREA_BRANCH', 'TERRITORY_BRANCH', 'NEAREST_BRANCH'],
  },
  skipLeave: true,
  consultTabs: ['planner', 'rank', 'near'],
  estimateTabs: ['rank', 'near'],
  estimateNeedsDeposit: true,
  // 견적 토스를 받은 뒤 24시간 안에만 반려(가맹팀 답, 2026-12-18)
  rejectHours: 24,
};

/** 'HH:MM' 또는 '24:00' */
export const ASSIGN_TIME_RE = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const toMin = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);

/** 수도권(서울·경기·인천) 출발지인가 — 수도권·지방 구분은 출발지 기준 */
export const isCapitalSido = (sido?: string | null) =>
  /^(서울|경기|인천)/.test((sido ?? '').trim());

/** 한국 시간으로 그날이 평일·토요일·일요일(공휴일 포함) 중 어느 시간표인가 */
export function assignDayKey(now = new Date()): AssignDayKey {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const ymd = kst.toISOString().slice(0, 10);
  const dow = kst.getUTCDay();
  if (dow === 0 || KR_HOLIDAYS[ymd]) return 'sunday';
  if (dow === 6) return 'saturday';
  return 'weekday';
}

/** 지금이 자동 배정 시간인가 */
export function assignIsAutoAt(rule: AssignTargetRule, now = new Date()): boolean {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  return (rule.auto[assignDayKey(now)] ?? []).some(
    (s) => min >= toMin(s.from) && min < toMin(s.to),
  );
}

/** 고객 요청사항에 자동으로 붙는 줄의 머리 — 이 머리로 시작하는 줄은 조건이 바뀌면 다시 쓴다 */
export const REQUEST_AUTO_PREFIX = { partner: '[제휴·전속]', capital: '[수도권 혜택]' } as const;
/** 출발지가 수도권이면 고객 요청사항에 넣는 혜택 */
export const CAPITAL_FREE_SERVICE = '매트리스 무료 청소';

/**
 * 고객 요청사항에 제휴·전속 내용과 수도권 혜택 줄을 맞춰 넣는다.
 * 예전에 자동으로 넣은 줄(머리로 알아봄)은 지우고 지금 조건대로 다시 붙인다. 직원이 쓴 다른 줄은 그대로.
 */
export function withAutoRequestLines(
  request: string,
  opts: { partnerName?: string | null; partnerBenefit?: string | null; fromSido?: string | null },
): string {
  const P = REQUEST_AUTO_PREFIX;
  const kept = (request ?? '')
    .split('\n')
    .filter((l) => !l.startsWith(P.partner) && !l.startsWith(P.capital));
  while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
  const auto: string[] = [];
  if (opts.partnerName) {
    const benefit = (opts.partnerBenefit ?? '').replace(/\s*\n\s*/g, ' / ').trim();
    auto.push(`${P.partner} ${opts.partnerName}${benefit ? ` — ${benefit}` : ''}`);
  }
  if (isCapitalSido(opts.fromSido)) auto.push(`${P.capital} ${CAPITAL_FREE_SERVICE}`);
  return [...kept, ...auto].join('\n');
}
