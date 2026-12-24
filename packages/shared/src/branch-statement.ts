/**
 * 가맹점 정산서 — 본사가 가맹점에 받을 돈(토스수수료·이사수수료)을 모아 정산서로 발행한다.
 * - 토스수수료: 본사가 상담 단계에서 가맹점에 넘긴(견적 토스) 접수마다 정액(출발지 수도권/지방).
 * - 이사수수료: 본사 플래너가 계약해 계약금을 본사가 받고 가맹점에 작업을 넘긴(작업 토스) 건 —
 *   이사비(옵션 뺀 작업비) × 비율 ÷ 1.1 − 본사가 먼저 받은 계약금. 음수면 본사가 가맹점에 줄 돈.
 *   비율은 CBM 단가(이사비 ÷ CBM) 구간표로 정한다 — 옛 CS 작업 정산(CalBlanceWork) 2023~2026년
 *   4,700여 건으로 확인: 3만 원 미만 10%, ~4만 15%, ~5만 18%, ~7만 20%, 그 위 25%(모두 ÷1.1),
 *   이사비 100만 원 미만은 이사비의 10%(÷1.1 없음). 옵션에는 수수료가 없다.
 * 정산은 매달이 아니다 — 본사가 원할 때 '이 날까지' 쌓인 것을 지점마다 한 장으로 만든다.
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
  /** 이사비가 이 금액 미만이면 구간표 대신 smallMoveRate */
  smallMoveLimit: number;
  /** 작은 이사 비율(0~1) — ÷1.1 없이 이사비에 바로 곱한다 */
  smallMoveRate: number;
  /** 이사수수료를 공급가(÷1.1)에 매기나 */
  moveVatExcluded: boolean;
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
  if (moveAmount < s.smallMoveLimit)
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
};

export type StatementLineKind = 'TOSS_FEE' | 'MOVE_FEE';
export type StatementStatus = 'ISSUED' | 'PAID' | 'CANCELED';

export interface StatementLine {
  kind: StatementLineKind;
  leadId: string;
  leadNo: string;
  contractId: string | null;
  customerName: string;
  /** 출발지(시·구) */
  region: string;
  /** 토스한 날(토스수수료) 또는 이사일(이사수수료) */
  date: string | null;
  /** 이사수수료: 이사비(옵션 뺀 작업비) */
  base: number | null;
  /** 이사수수료: CBM 단가(원/CBM) — 구간표를 쓴 경우 */
  unitPrice?: number | null;
  /** 이사수수료 비율(0~1) */
  rate: number | null;
  /** 수수료(토스수수료 정액 또는 이사비 × 비율) */
  fee: number;
  /** 이사수수료: 본사가 먼저 받은 계약금(빼는 돈) */
  deposit: number;
  /** 청구액 = 수수료 − 계약금 */
  amount: number;
}

export interface StatementSummary {
  orgUnitId: string;
  orgUnitName: string;
  tossCount: number;
  tossFee: number;
  moveCount: number;
  moveFee: number;
  depositOffset: number;
  total: number;
}
