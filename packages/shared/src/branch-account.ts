import type { AuthPrincipal } from './index';

// 가맹점(지점) 계정 — 볼 수 있는 메뉴와 부를 수 있는 서버 기능이 딱 정해져 있다(2026-12-31 결정).
// 권한 그룹에 다른 권한을 더 넣어도 여기 없는 메뉴·기능은 열리지 않는다.

/** 가맹점 계정이 보는 메뉴 — 이 순서대로, 묶음 없이 */
export const BRANCH_MENU_KEYS: readonly string[] = [
  'dashboard',
  'tasks',
  'closures',
  'leads',
  'branch-settlement',
  'materials',
];

/** 가맹점 역할만으로 자기 지점 범위를 보는 계정인가(본사 권한을 같이 가진 사람은 아니다) */
export const isBranchAccount = (
  p?: Pick<AuthPrincipal, 'permissions' | 'scopes'> | null,
): boolean =>
  !!p &&
  !p.permissions.includes('*') &&
  p.scopes.some((s) => s.roleCode === 'FRANCHISE') &&
  !p.scopes.some((s) => s.dataScope === 'ALL');

/** [메서드(빈 값 = 모두), 주소] — 앞의 /api는 뺀 주소 */
const BRANCH_API: readonly [string, RegExp][] = [
  // 로그인·내 정보·화면 틀
  ['', /^\/(auth|me)(\/|$)/],
  ['GET', /^\/menus\/me$/],
  ['GET', /^\/org-units(\/[^/]+)?$/],
  ['', /^\/employees\/(photos|[^/]+\/(photo|profile))$/],
  ['POST', /^\/system-logs\/client$/],
  // 대시보드 — 정해진 구성만(고치지 못한다)
  ['GET', /^\/dashboards\/me$/],
  ['POST', /^\/dashboards\/data$/],
  // 작업관리
  ['', /^\/tasks(\/|$)/],
  // 마감 캘린더 — 보기만
  ['GET', /^\/move-closures(\/logs)?$/],
  // 접수 → 견적 → 계약 → 작업(현장앱 포함)
  ['', /^\/(leads|estimates|estimate-files|contracts|planner|field|geo|data-access)(\/|$)/],
  ['', /^\/(work-orders|work-photos)(\/|$)/],
  ['', /^\/customers(\/|$)/],
  ['GET', /^\/partners\/options$/],
  ['GET', /^\/branch-territories\/(resolve|for-customer\/[^/]+)$/],
  [
    'GET',
    /^\/(common-codes|products|addon-services|cbm-items|room-templates|handling-methods|price-conditions)(\/|$)/,
  ],
  // 정산 관리 — 본사가 발행한 우리 지점 정산서만
  ['GET', /^\/settlements\/statements(\/[^/]+)?$/],
  // 자재/재고
  ['', /^\/(materials|material-orders)(\/|$)/],
];

/** 가맹점 계정이 이 서버 기능을 부를 수 있나 */
export function branchApiAllowed(method: string, path: string): boolean {
  const p = path.replace(/^\/api(?=\/)/, '').replace(/\/+$/, '');
  const m = method === 'HEAD' ? 'GET' : method;
  return BRANCH_API.some(([only, re]) => (!only || only === m) && re.test(p));
}
