import { APPLE } from '../../lib/palette';

/** 새 비밀번호 규칙 — 서버(ChangePasswordDto)와 같다: 8자 이상 + 영문 + 숫자 */
export const RULES = [
  { key: 'len', ok: (v: string) => v.length >= 8 },
  { key: 'alpha', ok: (v: string) => /[A-Za-z]/.test(v) },
  { key: 'digit', ok: (v: string) => /[0-9]/.test(v) },
  { key: 'special', ok: (v: string) => /[^A-Za-z0-9]/.test(v), optional: true },
] as const;

/** 쓸 수 있는 비밀번호인지(꼭 지킬 규칙만 본다) */
export const passwordOk = (v: string) =>
  RULES.filter((r) => !('optional' in r)).every((r) => r.ok(v));

/** 비밀번호 세기 — 0 없음 · 1 위험 · 2 보통 · 3 안전 */
export function passwordStrength(v: string): 0 | 1 | 2 | 3 {
  if (!v) return 0;
  if (!passwordOk(v)) return 1;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(v)).length;
  // 같은 글자 반복·연속 숫자만 잔뜩이면 한 단계 낮춘다
  const weak = /(.)\1{2,}/.test(v) || /(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)/i.test(v);
  const score =
    (v.length >= 12 ? 2 : v.length >= 10 ? 1 : 0) + (classes >= 3 ? 1 : 0) - (weak ? 1 : 0);
  return score >= 2 ? 3 : 2;
}
export const STRENGTH = [
  null,
  { key: 'weak', color: APPLE.red },
  { key: 'fair', color: APPLE.orange },
  { key: 'strong', color: APPLE.green },
] as const;
