import i18n, { tDyn } from '@web/i18n';
// 플래너 앱 API 응답 타입 — apps/api/src/modules/planner/planner.service.ts 와 1:1.

export interface PlannerLead {
  id: string;
  leadNo: string;
  status: string;
  rejected: boolean;
  /** 현장에서 바로 받은 접수 */
  site?: boolean;
  customerName: string;
  customerPhone: string | null;
  serviceLine: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  receivedDate: string;
  visitDate: string | null;
  visitTime: string | null;
  moveDate: string | null;
  plannerName: string | null;
  orgUnitName: string;
  estimateId: string | null;
  totalAmount: number | null;
  sheetCount: number;
}

export interface PlannerLeadDetail extends PlannerLead {
  customerRequest: string | null;
  productNote: string | null;
  owner: { name: string; phone: string | null } | null;
  partnerName: string | null;
  cancelKind: string | null;
  cancelReason: string | null;
}

/** 견적관리 탭 — 옛 플래너 앱과 같은 묶음(미견적·미계약·계약·작업·전체) */
export type StageKey = 'todo' | 'pending' | 'contracted' | 'work' | 'all';
export const STAGES: StageKey[] = ['todo', 'pending', 'contracted', 'work', 'all'];

export function stageOf(status: string): Exclude<StageKey, 'all'> | 'canceled' {
  if (status === 'RECEIVED' || status === 'CONSULT_TOSS') return 'todo';
  if (status === 'QUOTED' || status === 'CONTRACT_PENDING') return 'pending';
  if (status === 'CONTRACTED') return 'contracted';
  if (status === 'WORK_TOSS' || status === 'DONE') return 'work';
  return 'canceled';
}

/** 상태 칩 색 — 옛 앱에서 쓰던 색을 그대로(익숙한 색으로 상태를 알아보게) */
export const STATUS_COLOR: Record<string, string> = {
  RECEIVED: '#7c8ba1',
  REJECTED: '#7c8ba1',
  CONSULT_TOSS: '#e5574b',
  QUOTED: '#f0692a',
  CONTRACT_PENDING: '#f0692a',
  CONTRACTED: '#3a2fd0',
  WORK_TOSS: '#0b7fd6',
  DONE: '#1e1e1e',
  CANCELED: '#7c8ba1',
  UNCLOSED: '#7c8ba1',
};

export const statusKey = (l: Pick<PlannerLead, 'status' | 'rejected'>) =>
  l.rejected ? 'REJECTED' : l.status;
export const statusLabel = (l: Pick<PlannerLead, 'status' | 'rejected'>) =>
  tDyn(`plan.st.${statusKey(l)}`, l.status);

/** 오늘 기준 YYYY-MM-DD */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const dow = (date: Date) => tDyn(`misc2.dow.${date.getDay()}`, '');

/** "12월 11일 (금)" */
export function dayLabel(key: string | null): string {
  if (!key) return '-';
  const [y, m, d] = key.split('-').map(Number);
  return i18n.t('misc2.dayShort', { v0: m, v1: d, v2: dow(new Date(y, m - 1, d)) });
}

/** "14:30" → "오후 2:30" */
export function timeLabel(time: string | null): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const ap = h < 12 ? i18n.t('plan.am') : i18n.t('plan.pm');
  return `${ap} ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`;
}

export const visitLabel = (l: Pick<PlannerLead, 'visitDate' | 'visitTime'>) =>
  l.visitDate ? [dayLabel(l.visitDate), timeLabel(l.visitTime)].filter(Boolean).join(' ') : '';

/** 짧게 — "12.14(월) 09:00" (이름 줄 방문 예약 표시) */
export const visitShort = (l: Pick<PlannerLead, 'visitDate' | 'visitTime'>) => {
  if (!l.visitDate) return '';
  const [y, m, d] = l.visitDate.split('-').map(Number);
  const day = `${m}.${d}(${dow(new Date(y, m - 1, d))})`;
  return l.visitTime ? `${day} ${l.visitTime.slice(0, 5)}` : day;
};

export const fullAddr = (addr: string | null, detail: string | null) =>
  [addr, detail].filter(Boolean).join(' ');

/** 지도 앱으로 — 카카오맵 검색 링크(앱이 깔려 있으면 앱으로 열린다) */
export const mapLink = (addr: string) =>
  `https://map.kakao.com/link/search/${encodeURIComponent(addr)}`;
