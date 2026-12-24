/**
 * 가맹점 정산서 — 본사가 가맹점에 받을 돈(토스수수료·이사수수료)을 모아 정산서로 발행한다.
 * - 토스수수료: 본사가 상담 단계에서 가맹점에 넘긴(견적 토스) 접수마다 정액(출발지 수도권/지방).
 * - 이사수수료: 본사 플래너가 계약해 계약금을 본사가 받고 가맹점에 작업을 넘긴(작업 토스) 건 —
 *   전체 이사비 × 비율 − 본사가 먼저 받은 계약금. 음수면 본사가 가맹점에 줄 돈.
 * 정산은 매달이 아니다 — 본사가 원할 때 '이 날까지' 쌓인 것을 지점마다 한 장으로 만든다.
 */
export interface SettlementSettingData {
  /** 견적 토스 1건당 토스수수료(원) — 출발지 수도권/지방 */
  tossFee: { capital: number; local: number };
  /** 취소된 접수도 토스수수료를 받을지 */
  tossFeeOnCanceled: boolean;
  /** 이사수수료 비율(0~1) — 지점별로 따로 정하지 않으면 이 값 */
  moveRate: number;
  /** 지점별 이사수수료 비율 { orgUnitId: 0~1 } */
  branchMoveRates: Record<string, number>;
}

export const SETTLEMENT_SETTING_DEFAULT: SettlementSettingData = {
  tossFee: { capital: 50000, local: 30000 },
  // 토스수수료는 토스하는 순간 생긴다(계약·취소와 상관없음 — 가맹팀 답, 2026-12-18)
  tossFeeOnCanceled: true,
  moveRate: 0.2,
  branchMoveRates: {},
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
  /** 이사수수료: 전체 이사비 */
  base: number | null;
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
