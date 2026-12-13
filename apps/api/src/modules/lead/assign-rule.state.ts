import { ASSIGN_RULE_DEFAULT, type AssignRuleData } from '@tongin/shared';

/**
 * 지금 쓰는 배정 규칙 — 접수가 들어올 때마다 DB를 읽지 않게 메모리에 둔다(서버 한 대).
 * AssignRuleService가 켤 때·저장할 때 바꾼다. 읽기 전이면 기본값(지금까지 운영과 같음).
 */
let current: AssignRuleData = ASSIGN_RULE_DEFAULT;
export const assignRule = () => current;
export const setAssignRule = (s: AssignRuleData) => {
  current = s;
};
