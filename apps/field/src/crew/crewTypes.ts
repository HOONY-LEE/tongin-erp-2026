import { tDyn } from '@web/i18n';
import type { FieldWorkOrder } from '@web/field/fieldTypes';

/** 작업 상태 칩 색 — 대기 회색, 진행 파랑, 완료 초록 */
export const WORK_COLOR: Record<string, string> = {
  ASSIGNED: '#7c8ba1',
  IN_PROGRESS: '#0b7fd6',
  DONE: '#16a34a',
  CANCELED: '#9BAABB',
};
export const workStatusLabel = (status: string) => tDyn(`misc2.wo.${status}`, status);

/** 내 작업 탭 — 오늘·다가오는·진행 중·끝난·전체 */
export type WorkTab = 'today' | 'upcoming' | 'active' | 'done' | 'all';
export const WORK_TABS: WorkTab[] = ['today', 'upcoming', 'active', 'done', 'all'];

export function inTab(w: FieldWorkOrder, tab: WorkTab, today: string): boolean {
  if (tab === 'all') return true;
  if (tab === 'today') return w.scheduledDate === today;
  if (tab === 'upcoming')
    return !!w.scheduledDate && w.scheduledDate > today && w.status !== 'DONE';
  if (tab === 'active') return w.status === 'IN_PROGRESS';
  return w.status === 'DONE';
}

/** 길찾기 — 좌표가 있으면 핀으로, 없으면 주소 검색으로(카카오맵 앱이 있으면 앱으로) */
export function directionsLink(addr: string, lat?: number | null, lng?: number | null): string {
  return lat && lng
    ? `https://map.kakao.com/link/to/${encodeURIComponent(addr)},${lat},${lng}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(addr)}`;
}
