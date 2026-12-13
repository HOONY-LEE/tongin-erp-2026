// 상담 설정 — 대표번호 전화를 언제 사람이 받고 언제 AI 상담원이 받을지, 안내 멘트. 화면·서버 공용.
import { KR_HOLIDAYS } from './hr';

/** 사람이 받는 시간(한국 시간, 'HH:MM'). null이면 그날은 하루 종일 AI */
export interface CsStaffWindow {
  from: string;
  to: string;
}

/** AUTO 시간표대로 · STAFF 늘 사람(받을 사람이 없으면 안내 멘트 후 콜백) · AI 늘 AI 상담원 */
export type CsAnswerMode = 'AUTO' | 'STAFF' | 'AI';

export interface CsSettingData {
  mode: CsAnswerMode;
  /** 월~금 */
  weekday: CsStaffWindow | null;
  saturday: CsStaffWindow | null;
  /** 일요일·공휴일 */
  sunday: CsStaffWindow | null;
  /** 받을 상담원이 없을 때(퇴근 전 자리 비움 등) 안내 멘트 */
  msgCallback: string;
  /** 모든 상담원이 통화 중일 때 안내 멘트 */
  msgBusy: string;
}

export const CS_SETTING_DEFAULT: CsSettingData = {
  mode: 'AUTO',
  weekday: { from: '09:00', to: '18:00' },
  saturday: { from: '09:00', to: '18:00' },
  sunday: { from: '09:00', to: '18:00' },
  msgCallback: '통인익스프레스입니다. 전화 주셔서 감사합니다. 상담원이 바로 전화드리겠습니다.',
  msgBusy:
    '통인익스프레스입니다. 지금 모든 상담원이 상담 중입니다. 순서대로 곧 다시 전화드리겠습니다.',
};

export const CS_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);

/** 그날 쓰는 시간표 — 공휴일은 일요일 시간표 */
export function csWindowOn(s: CsSettingData, now = new Date()): CsStaffWindow | null {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const ymd = kst.toISOString().slice(0, 10);
  const dow = kst.getUTCDay();
  if (dow === 0 || KR_HOLIDAYS[ymd]) return s.sunday;
  if (dow === 6) return s.saturday;
  return s.weekday;
}

/** 지금 사람이 받는 시간인가(한국 시간) */
export function csIsStaffTime(s: CsSettingData, now = new Date()): boolean {
  if (s.mode === 'STAFF') return true;
  if (s.mode === 'AI') return false;
  const w = csWindowOn(s, now);
  if (!w) return false;
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  return min >= toMin(w.from) && min < toMin(w.to);
}
