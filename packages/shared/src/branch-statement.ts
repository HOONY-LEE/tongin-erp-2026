/**
 * 가맹점 정산서 — 지점마다 한 달에 한 장. 양식·계산은 옛 CS 정산서와 같다(코인잔액만 뺌).
 * - 청구내역: 상호사용료(월 고정), 이사수수료, 토스수수료(견적 토스마다 정액), 가맹비·보증금·기타(직접 넣기)
 * - 입금내역: 본사가 먼저 받은 계약금, 전속·B2B 작업비, 지점이 본사에 보낸 돈, 본사가 지점에 보낸 돈(음수)
 * - 이사수수료(일반·제휴): 이사매출(옵션 뺀 작업비) × 비율 ÷ 1.1.
 *   비율은 CBM 단가(이사비 ÷ CBM) 구간표로 정한다 — 옛 CS 작업 정산(CalBlanceWork) 2023~2026년
 *   4,700여 건으로 확인: 3만 원 미만 10%, ~4만 15%, ~5만 18%, ~7만 20%, 그 위 25%(모두 ÷1.1),
 *   이사비 100만 원 이하는 이사비의 10%(÷1.1 없음). 옵션에는 수수료가 없다.
 * - 작업비(전속·B2B): 매출(이사+옵션)에서 본사 몫 15%(100만 원 이하는 10%)를 뺀 금액 — 2025~2026년 1,300여 건으로 확인
 * - 당월누적잔액 = 전월미수 + 청구 − 입금. 음수면 본사가 지점에 줄 돈
 */
export interface SettlementSettingData {
  /** 견적 토스 1건당 토스수수료(원) — 출발지 수도권/지방 */
  tossFee: { capital: number; local: number };
  /** 취소된 접수도 토스수수료를 받을지 */
  tossFeeOnCanceled: boolean;
  /** CBM을 모를 때(톤 견적 등)의 이사수수료 비율(0~1) */
  moveRate: number;
  /** 지점별 이사수수료 비율 { orgUnitId: 0~1 } — 정하면 구간표 대신 이 비율(옛 CS '직영자체' 같은 경우) */
  branchMoveRates: Record<string, number>;
  /** 상품별 이사수수료 비율 { 상품코드: 0~1 } — 정하면 구간표 대신 이 비율(옛 CS: 보관이사 15%) */
  productMoveRates: Record<string, number>;
  /** CBM 단가 구간표 — 단가(원/CBM)가 upTo 이하이면 그 비율. 마지막 줄은 upTo null(그 위 전부) */
  moveTiers: MoveTier[];
  /** 이사비가 이 금액 이하면 구간표 대신 smallMoveRate */
  smallMoveLimit: number;
  /** 작은 이사 비율(0~1) — ÷1.1 없이 이사비에 바로 곱한다 */
  smallMoveRate: number;
  /** 이사수수료를 공급가(÷1.1)에 매기나 */
  moveVatExcluded: boolean;
  /** 전속·B2B — 매출(이사+옵션)에서 본사 몫(0~1). 나머지가 지점 작업비 */
  workShareRate: number;
  /** 전속만 — 매출이 이 금액 이하면 workShareSmallRate(기업이전은 늘 workShareRate) */
  workShareSmallLimit: number;
  workShareSmallRate: number;
}
export interface MoveTier {
  /** 이 단가(원/CBM)까지. null = 그 위 전부 */
  upTo: number | null;
  rate: number;
}

/** 이사수수료 한 건 계산 — 정산서와 설정 화면 미리보기가 같이 쓴다 */
export function moveFeeOf(
  s: Pick<
    SettlementSettingData,
    'moveRate' | 'moveTiers' | 'smallMoveLimit' | 'smallMoveRate' | 'moveVatExcluded'
  >,
  moveAmount: number,
  cbm: number,
  /** 지점·상품별로 따로 정한 비율 — 있으면 구간표·작은 이사 대신 이 비율 */
  fixedRate?: number,
): {
  rate: number;
  fee: number;
  unitPrice: number | null;
  basis: 'FIXED' | 'SMALL' | 'TIER' | 'FLAT';
} {
  // 옛 CS와 같이 공급가를 먼저 원 단위로 반올림하고 비율을 곱한다(1,700,000 → 1,545,455 × 10% = 154,546)
  const supply = s.moveVatExcluded ? Math.round(moveAmount / 1.1) : moveAmount;
  if (fixedRate != null)
    return {
      rate: fixedRate,
      fee: Math.round(supply * fixedRate),
      unitPrice: null,
      basis: 'FIXED',
    };
  const unitPrice = cbm > 0 ? Math.round(moveAmount / cbm) : null;
  if (moveAmount <= s.smallMoveLimit)
    return {
      rate: s.smallMoveRate,
      fee: Math.round(moveAmount * s.smallMoveRate),
      unitPrice,
      basis: 'SMALL',
    };
  if (unitPrice == null)
    return {
      rate: s.moveRate,
      fee: Math.round(supply * s.moveRate),
      unitPrice,
      basis: 'FLAT',
    };
  const tier = s.moveTiers.find((t) => t.upTo == null || unitPrice <= t.upTo) ?? s.moveTiers.at(-1);
  const rate = tier?.rate ?? s.moveRate;
  return { rate, fee: Math.round(supply * rate), unitPrice, basis: 'TIER' };
}

export const SETTLEMENT_SETTING_DEFAULT: SettlementSettingData = {
  tossFee: { capital: 50000, local: 30000 },
  // 토스수수료는 토스하는 순간 생긴다(계약·취소와 상관없음 — 가맹팀 답, 2026-12-18)
  tossFeeOnCanceled: true,
  moveRate: 0.2,
  branchMoveRates: {},
  productMoveRates: { 'P-STORE': 0.15 },
  moveTiers: [
    { upTo: 29999, rate: 0.1 },
    { upTo: 40000, rate: 0.15 },
    { upTo: 50000, rate: 0.18 },
    { upTo: 70000, rate: 0.2 },
    { upTo: null, rate: 0.25 },
  ],
  smallMoveLimit: 1_000_000,
  smallMoveRate: 0.1,
  moveVatExcluded: true,
  workShareRate: 0.15,
  workShareSmallLimit: 1_000_000,
  workShareSmallRate: 0.1,
};

export type StatementLineKind = 'TOSS_FEE' | 'MOVE_FEE' | 'WORK_COST';
export type StatementStatus = 'ISSUED' | 'CANCELED';
/** 구분 — 전속·B2B는 본사가 고객사에서 돈을 받고 지점에 작업비를 준다 */
export type StatementDiv = 'GENERAL' | 'EXCLUSIVE' | 'B2B';

export interface StatementLine {
  kind: StatementLineKind;
  leadId: string | null;
  leadNo: string;
  contractId: string | null;
  customerName: string;
  /** 출발지(시·구) */
  region: string;
  /** 작업일(이사일) 또는 상담예정일(견적토스 — 없으면 토스한 날) */
  date: string | null;
  div: StatementDiv | null;
  /** 이사매출(옵션 뺀 작업비) */
  base: number | null;
  /** 옵션매출 */
  optionBase: number;
  /** 이사수수료 비율 또는 본사 몫(전속·B2B)(0~1) */
  rate: number | null;
  /** 이사수수료·토스수수료(부가세 전) */
  fee: number;
  /** 본사가 먼저 받은 계약금 */
  deposit: number;
  /** 본사가 지점에 줄 작업비(부가세 전) */
  workCost: number;
  /** 이 줄의 정산액(부가세 포함) — 받을 돈 − 줄 돈 */
  amount: number;
  /** 비고(전속 업체·상품) */
  note: string | null;
  /** 견적토스 주소 */
  address: string | null;
}

/** 청구내역(본사가 받을 돈, 부가세 포함) */
export const CHARGE_KEYS = [
  'franchiseFee',
  'royalty',
  'moveFee',
  'optionFee',
  'tossFee',
  'guarantee',
  'etc',
] as const;
/** 입금내역(본사가 받은 돈·지점에 줄 돈) */
export const DEPOSIT_KEYS = ['hqToBranch', 'branchToHq', 'contract', 'workCost'] as const;
export type ChargeKey = (typeof CHARGE_KEYS)[number];
export type DepositKey = (typeof DEPOSIT_KEYS)[number];
export type LedgerCategory = ChargeKey | DepositKey;
/** 사람이 넣을 수 있는 항목 — 자동으로 모이는 칸도 조정(±)할 수 있게 모두 */
export const LEDGER_CATEGORIES: readonly LedgerCategory[] = [
  'branchToHq',
  'hqToBranch',
  'franchiseFee',
  'guarantee',
  'etc',
  'royalty',
  'moveFee',
  'optionFee',
  'tossFee',
  'contract',
  'workCost',
];

export interface StatementForm {
  charges: Record<ChargeKey, number>;
  deposits: Record<DepositKey, number>;
  chargeTotal: number;
  depositTotal: number;
  /** 전월미수 */
  prevBalance: number;
  /** 당월누적잔액 = 전월미수 + 청구 − 입금 */
  closing: number;
  /** 앞 다섯 달 누적잔액(오래된 달부터). 기록이 없으면 null */
  history: { month: string; balance: number | null }[];
}

export interface LedgerEntryRow {
  id: string;
  date: string;
  category: LedgerCategory;
  amount: number;
  memo: string | null;
  /** 결제정보 — 본사 화면에서만 */
  paymentInfo?: string | null;
  /** 들어간 정산서(발행 뒤에는 고칠 수 없다) */
  statementId?: string | null;
  statementNo?: string | null;
  createdByName?: string | null;
}
/** 가맹점 정산 — 왼쪽 지점 목록 한 줄 */
export interface LedgerBranch {
  orgUnitId: string;
  name: string;
  isActive: boolean;
  /** 마지막 정산서의 끝 날과 누적잔액 */
  lastUntil: string | null;
  closing: number | null;
  /** 그 뒤에 넣은 돈(아직 정산서에 안 들어감) */
  branchToHq: number;
  hqToBranch: number;
}

/** 이 달부터 새 시스템에서 정산서를 만든다(그 전 달은 옛 CS에서 옮긴 정산) */
export const STATEMENT_START_MONTH = '2027-01';

/** 'YYYY-MM'을 n달 옮긴다 */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** 그 달의 마지막 날 'YYYY-MM-DD' */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * 전속·기업이전 작업비 — 매출(이사+옵션)에서 본사 몫을 뺀 금액(부가세 전).
 * 기업이전은 금액과 상관없이 늘 15%, 전속은 100만 원까지 10%·넘으면 15%(값은 정산 설정).
 */
export function workCostOf(
  s: Pick<SettlementSettingData, 'workShareRate' | 'workShareSmallLimit' | 'workShareSmallRate'>,
  div: 'EXCLUSIVE' | 'B2B',
  sales: number,
): { rate: number; cost: number } {
  const small = div === 'EXCLUSIVE' && sales <= s.workShareSmallLimit;
  const rate = small ? s.workShareSmallRate : s.workShareRate;
  return { rate, cost: Math.round(sales * (1 - rate)) };
}

const withVat = (v: number) => Math.round((v * 11) / 10);

/**
 * 정산서 양식 값 — 옛 CS 정산서와 같은 계산: 줄 합계(부가세 전)에 10%를 더해 위 칸에 적는다.
 * 본사→지점 지급액은 입금내역에서 빼므로(누적잔액이 늘어난다) 음수로 적는다.
 */
export function buildStatementForm(input: {
  lines: StatementLine[];
  entries: { category: LedgerCategory; amount: number }[];
  /** 월 상호사용료(부가세 전) */
  royalty: number;
  /** 상호사용료를 몇 달 치 넣나(기본 1) */
  royaltyMonths?: number;
  prevBalance: number;
  history: StatementForm['history'];
}): StatementForm {
  const sum = (f: (l: StatementLine) => number) => input.lines.reduce((s, l) => s + f(l), 0);
  const hand = (c: LedgerCategory) =>
    input.entries.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0);
  const charges: StatementForm['charges'] = {
    franchiseFee: hand('franchiseFee'),
    // 상호사용료 부가세는 옛 CS처럼 원 아래를 버린다(272,728 → 300,000)
    royalty:
      (input.royalty + Math.floor(input.royalty / 10)) * (input.royaltyMonths ?? 1) +
      hand('royalty'),
    moveFee: withVat(sum((l) => (l.kind === 'MOVE_FEE' ? l.fee : 0))) + hand('moveFee'),
    optionFee: hand('optionFee'),
    tossFee: withVat(sum((l) => (l.kind === 'TOSS_FEE' ? l.fee : 0))) + hand('tossFee'),
    guarantee: hand('guarantee'),
    etc: hand('etc'),
  };
  const deposits: StatementForm['deposits'] = {
    hqToBranch: 0 - hand('hqToBranch') || 0,
    branchToHq: hand('branchToHq'),
    contract: sum((l) => l.deposit) + hand('contract'),
    workCost: withVat(sum((l) => l.workCost)) + hand('workCost'),
  };
  const total = (o: Record<string, number>) => Object.values(o).reduce((s, v) => s + v, 0);
  const chargeTotal = total(charges);
  const depositTotal = total(deposits);
  return {
    charges,
    deposits,
    chargeTotal,
    depositTotal,
    prevBalance: input.prevBalance,
    closing: input.prevBalance + chargeTotal - depositTotal,
    history: input.history,
  };
}

/** 한 달 화면의 지점 한 줄 */
export interface StatementMonthRow {
  orgUnitId: string;
  orgUnitName: string;
  /** 정산 기간 */
  from: string;
  until: string;
  /** 발행한 정산서(없으면 아직 계산만) */
  statementId: string | null;
  statementNo: string | null;
  status: 'PENDING' | 'ISSUED' | 'LEGACY';
  prevBalance: number;
  chargeTotal: number;
  depositTotal: number;
  closing: number;
  workCount: number;
  tossCount: number;
  issuedAt: string | null;
  /** 발행 전 — 앞달 상호사용료(부가세 포함). 이번 달과 같거나 모르면 null */
  royaltyWas?: number | null;
  /** 지점에 문자로 보낸 때 */
  sentAt?: string | null;
}

/** 정산서 한 장(미리 보기·발행한 것 같이) */
export interface StatementDoc {
  id: string | null;
  statementNo: string | null;
  orgUnitId: string;
  orgUnitName: string;
  orgUnitCode: string | null;
  ownerName: string | null;
  month: string;
  /** 정산 기간 */
  from: string;
  until: string;
  /** 지점에 문자로 보낸 때 */
  sentAt: string | null;
  status: 'PENDING' | 'ISSUED' | 'CANCELED';
  legacy: boolean;
  memo: string | null;
  issuedAt: string | null;
  issuedByName: string | null;
  form: StatementForm;
  lines: StatementLine[];
  entries: LedgerEntryRow[];
  /** 앞 정산서가 하나도 없다(전월미수가 틀릴 수 있다) */
  prevMissing: boolean;
  /** 발행 전 — 앞 정산서와 이 정산서 사이에 비는 기간의 첫날 */
  gapFrom?: string | null;
  /** 발행 전 — 기간보다 앞서 생겼는데 아직 정산서에 안 들어간 건수 */
  earlier?: number;
  /** 발행 전 — 앞달 상호사용료(부가세 포함). 이번 달과 같거나 모르면 null */
  royaltyWas: number | null;
}
