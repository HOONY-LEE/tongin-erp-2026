// 사이드바 메뉴 카탈로그 + 메뉴 구성(레이아웃) — 화면·서버 공용.
//
// 메뉴가 보이는 조건은 두 겹이다.
//  1) 메뉴 구성에 들어 있어야 한다 — 관리자가 팀(조직)·권한 그룹·직책별로 '보일 메뉴'를 고른다.
//  2) 권한이 있어야 한다 — 구성에 있어도 권한이 없으면 안 보인다(구성은 '보여줄 것'이지 권한이 아니다).
// 묶음과 순서는 모두에게 똑같다(DEFAULT_MENU_LAYOUT) — 팀·개인마다 바꾸지 않는다.

/** 메뉴 한 개. key는 경로에서 앞 '/'를 뗀 것 */
export interface MenuDef {
  key: string;
  path: string;
  /** 기본 이름(한국어). 화면은 i18n `nav.<i18n>`이 있으면 그걸 쓴다 */
  label: string;
  i18n?: string;
  /** lucide-react 아이콘 이름 */
  icon: string;
  /** 이 권한이 있어야 보인다 */
  perm?: string;
  /** 이 중 하나만 있어도 보인다(여러 화면을 탭으로 묶은 메뉴) — 있으면 perm 대신 쓴다 */
  anyPerm?: string[];
  /** 권한 대신 '직원과 연결된 계정'이면 보인다(결재·휴가·근태 같은 본인 업무) */
  selfService?: boolean;
  /** 자체 메뉴가 없는 하위 화면 경로 — 이 메뉴의 탭·선택표시를 유지한다 */
  owns?: string[];
  /** 한 줄 설명(메뉴 관리 화면) */
  desc?: string;
}

export const MENU_CATALOG: readonly MenuDef[] = [
  // 공통
  {
    key: 'dashboard',
    path: '/dashboard',
    label: '대시보드',
    i18n: 'dashboard',
    icon: 'LayoutDashboard',
    perm: 'STATS.READ',
    desc: '권한 그룹에 지정된 대시보드',
  },
  {
    key: 'ai',
    path: '/ai',
    label: 'AI 에이전트',
    i18n: 'ai',
    icon: 'Bot',
    perm: 'AI.USE',
    desc: 'AI에게 조회·작업 맡기기',
  },
  {
    key: 'notices',
    path: '/notices',
    label: '공지사항',
    i18n: 'notices',
    icon: 'Megaphone',
    perm: 'NOTICE.READ',
    selfService: true,
    desc: '전사·팀 공지',
  },
  {
    key: 'tasks',
    path: '/tasks',
    label: '작업관리',
    i18n: 'tasks',
    icon: 'ListTodo',
    perm: 'TASK.READ',
    selfService: true,
    desc: '담당자별 업무·요청·진행 상황',
  },
  {
    key: 'approvals',
    path: '/approvals',
    label: '결재함',
    i18n: 'approvals',
    icon: 'FileSignature',
    selfService: true,
    desc: '전자결재',
  },
  {
    key: 'duties',
    path: '/duties',
    label: '업무분장',
    i18n: 'duties',
    icon: 'ClipboardList',
    selfService: true,
    desc: '조직·직원별 역할과 맡은 업무 범위',
  },
  {
    key: 'knowledge',
    path: '/knowledge',
    label: '지식베이스',
    i18n: 'knowledge',
    icon: 'Network',
    selfService: true,
    desc: '회사 문서·지침·원칙 — AI가 일할 때 근거로 읽는다',
  },
  {
    key: 'toss',
    path: '/toss',
    label: '견적 토스',
    i18n: 'toss',
    icon: 'Route',
    perm: 'LEAD.TOSS',
    desc: '본사에 있는 상담 전 접수를 본사 플래너·가맹점에 넘기기',
  },
  {
    key: 'work-toss',
    path: '/work-toss',
    label: '작업 토스',
    i18n: 'workToss',
    icon: 'Truck',
    perm: 'LEAD.TOSS',
    desc: '본사가 상담해 계약금까지 들어온 건을 가맹점에 넘기기',
  },
  {
    key: 'assign-rules',
    path: '/assign-rules',
    label: '배정 관리',
    i18n: 'assignRules',
    icon: 'SlidersHorizontal',
    perm: 'LEAD.ASSIGN_RULE',
    desc: '자동 배정 시간·순서(평일·주말, 수도권·지방), 견적·작업 토스 규칙',
  },
  {
    key: 'territory',
    path: '/branch-territory',
    label: '담당 영역 지도',
    i18n: 'territory',
    icon: 'MapPinned',
    perm: 'ORG_UNIT.READ',
    desc: '시·군·구마다 담당 가맹점·본사 플래너를 지도에 보고 정하기',
  },
  {
    key: 'ceo-approvals',
    path: '/ceo-approvals',
    label: '대표 승인',
    i18n: 'ceoApprovals',
    icon: 'ShieldCheck',
    perm: 'DATA_ACCESS.APPROVE',
    desc: '1년 지난 데이터 열람·내보내기 요청 승인 · 토스 권한 줄 사람 정하기',
  },
  {
    key: 'business-flow',
    path: '/business-flow',
    label: '업무 흐름',
    i18n: 'businessFlow',
    icon: 'Route',
    selfService: true,
    desc: '이사 접수부터 정산까지 회사 업무 흐름도',
  },
  {
    key: 'spaces',
    path: '/spaces',
    label: '공간 예약',
    i18n: 'spaces',
    icon: 'DoorOpen',
    selfService: true,
    desc: '회의실·파티룸 등 공간 예약·대여',
  },
  {
    key: 'drive',
    path: '/drive',
    label: '드라이브',
    i18n: 'drive',
    icon: 'HardDrive',
    selfService: true,
    desc: '내 드라이브·조직 드라이브·공유 드라이브, 구글 드라이브 연동',
  },
  {
    key: 'leave',
    path: '/leave',
    label: '휴가',
    i18n: 'leave',
    icon: 'Plane',
    perm: 'LEAVE.READ',
    selfService: true,
  },
  {
    key: 'attendance',
    path: '/attendance',
    label: '근태',
    i18n: 'attendance',
    icon: 'CalendarClock',
    perm: 'ATTENDANCE.READ',
    selfService: true,
  },
  // 이사·고객 운영
  {
    key: 'callcenter',
    path: '/callcenter',
    label: '콜센터 접수',
    i18n: 'callcenter',
    icon: 'Headphones',
    perm: 'LEAD.CREATE',
    owns: ['/cs-settings'],
    desc: '고객관리부 콜 상담 — 자동 배분·아웃콜 콜백·바로 접수',
  },
  {
    key: 'smsHistory',
    path: '/sms-history',
    label: '문자 발송 내역',
    i18n: 'smsHistory',
    icon: 'MessageSquareText',
    perm: 'LEAD.CREATE',
    desc: '콜센터 접수에서 내가 보낸 문자(권한이 있으면 모든 상담원)',
  },
  {
    key: 'extensions',
    path: '/extensions',
    label: '내선 관리',
    i18n: 'extensions',
    icon: 'PhoneForwarded',
    perm: 'CS_CALL.EXTENSIONS',
    desc: '사무실 직원·부서 내선 — 상담 중 한 번에 돌려주기',
  },
  {
    key: 'leads',
    path: '/leads',
    label: '접수등록(통합)',
    i18n: 'leads',
    icon: 'Inbox',
    perm: 'LEAD.READ',
    owns: ['/estimates', '/contracts', '/work-orders'],
    desc: '접수 → 견적 → 계약 → 작업',
  },
  {
    key: 'closures',
    path: '/closures',
    label: '마감 캘린더',
    i18n: 'closures',
    icon: 'CalendarX2',
    perm: 'LEAD.READ',
    desc: '지점별 이사일 마감 보기·걸기 · 누가 바꿨는지 기록',
  },
  {
    key: 'chatbot',
    path: '/chatbot',
    label: '챗봇 상담',
    i18n: 'chatbot',
    icon: 'Bot',
    perm: 'LEAD.READ',
    desc: '홈페이지 챗봇 대화 내역 · 연락처·접수 연결',
  },
  {
    key: 'calendar',
    path: '/calendar',
    label: '캘린더',
    i18n: 'calendar',
    icon: 'CalendarDays',
    perm: 'WORK_ORDER.READ',
    desc: '이사·작업 일정',
  },
  {
    key: 'customer-settlement',
    path: '/customer-settlement',
    label: '고객 정산',
    i18n: 'customerSettlement',
    icon: 'Banknote',
    perm: 'PAYMENT.READ',
    // 입금확인은 입금 권한, 미수금·월별 입금은 정산 권한 — 하나만 있어도 메뉴가 보인다
    anyPerm: ['PAYMENT.READ', 'SETTLEMENT.READ'],
    owns: ['/payments-confirm', '/settlements'],
    desc: '고객 계약금·잔금 입금확인, 미수금, 월별 입금',
  },
  {
    key: 'support',
    path: '/support',
    label: '고객A/S',
    i18n: 'support',
    icon: 'LifeBuoy',
    perm: 'SUPPORT.READ',
    desc: 'CS상담·클레임·A/S',
  },
  {
    key: 'customers',
    path: '/customers',
    label: '고객관리',
    i18n: 'customers',
    icon: 'UserRound',
    perm: 'CUSTOMER.READ',
  },
  {
    key: 'alliances',
    path: '/alliances',
    label: '제휴관리',
    i18n: 'alliances',
    icon: 'Handshake',
    perm: 'PARTNER.READ',
    desc: '제휴사(회원 이사 · 본사·가맹점 배정) 목록과 혜택',
  },
  {
    key: 'exclusives',
    path: '/exclusives',
    label: '전속관리',
    i18n: 'exclusives',
    icon: 'BadgeCheck',
    perm: 'PARTNER.READ',
    desc: '전속 계약사(임직원 이사 · 본사 배정) 목록과 조건',
  },
  {
    key: 'campaigns',
    path: '/campaigns',
    label: '마케팅',
    i18n: 'campaigns',
    icon: 'Send',
    perm: 'MARKETING.READ',
    desc: '문자·알림톡 캠페인',
  },
  // 지점·가맹
  {
    key: 'branches',
    path: '/branches',
    label: '가맹점 관리',
    i18n: 'branches',
    icon: 'Store',
    perm: 'ORG_UNIT.READ',
    // 탭마다 권한이 달라 그중 하나만 있어도 보인다(목록·계약·관리 기록·발주·가맹 상담)
    anyPerm: ['ORG_UNIT.READ', 'FRANCHISE.READ', 'BRANCH_CASE.READ', 'MATERIAL_ORDER.READ'],
    owns: ['/franchise', '/franchise-leads', '/branch-cases', '/material-orders'],
    desc: '가맹점(지점) 목록·계약·가맹비·관리 기록·발주·가맹 상담',
  },
  {
    key: 'branch-settlement',
    path: '/branch-settlement',
    label: '가맹점 정산',
    i18n: 'branchSettlement',
    icon: 'ReceiptText',
    perm: 'SETTLEMENT.READ',
    desc: '가맹점과 주고받은 돈 넣기 · 정산서 발행·보내기',
  },
  {
    key: 'materials',
    path: '/materials',
    label: '자재/재고',
    i18n: 'materials',
    icon: 'Package',
    perm: 'MATERIAL.READ',
  },
  // 정산·경영
  {
    key: 'billing',
    path: '/billing',
    label: '청구·마진',
    i18n: 'billing',
    icon: 'Receipt',
    perm: 'BILLING.READ',
  },
  {
    key: 'hr',
    path: '/hr',
    label: '인사·성과',
    i18n: 'hr',
    icon: 'Award',
    perm: 'HR.READ',
  },
  {
    key: 'performance',
    path: '/performance',
    label: '성과 평가',
    i18n: 'performance',
    icon: 'Hexagon',
    perm: 'HR.READ',
  },
  {
    key: 'assets',
    path: '/assets',
    label: '계약·자산 관리',
    i18n: 'assets',
    icon: 'Landmark',
    perm: 'ASSET.READ',
    desc: '임대차·상표권·보험 등 만료일 관리',
  },
  // 기준정보·시스템
  {
    key: 'product-mgmt',
    path: '/product-mgmt',
    label: '상품관리',
    i18n: 'productMgmt',
    icon: 'Tag',
    perm: 'PRODUCT.READ',
    owns: ['/products', '/cbm-items'],
    desc: '상품·이사물품·공통코드',
  },
  {
    key: 'partner-mgmt', // 예전 '거래처 관리' — 저장된 메뉴 구성이 이어지게 key는 그대로
    path: '/b2b-crm',
    label: '기업이전',
    i18n: 'b2bMove',
    icon: 'Building2',
    perm: 'B2B_CRM.READ',
    owns: ['/partner-mgmt'],
    desc: '기업이전 영업 — 업체별 상담·견적·수주 진행',
  },
  {
    key: 'org-mgmt',
    path: '/org-mgmt',
    label: '조직관리',
    i18n: 'orgMgmt',
    icon: 'Building2',
    perm: 'ORG_UNIT.READ',
    owns: ['/org-units'],
  },
  {
    key: 'accounts',
    path: '/accounts',
    label: '계정·권한',
    i18n: 'accounts',
    icon: 'ShieldCheck',
    perm: 'USER.READ',
  },
  {
    key: 'menu-mgmt',
    path: '/menu-mgmt',
    label: '메뉴 관리',
    i18n: 'menuMgmt',
    icon: 'PanelsTopLeft',
    perm: 'MENU.READ',
    desc: '팀·권한 그룹별 사이드바 메뉴 구성',
  },
  {
    key: 'agent-builder',
    path: '/agent-builder',
    label: 'Agent Builder',
    i18n: 'aiAgents',
    icon: 'Workflow',
    perm: 'AI.MANAGE',
  },
  {
    key: 'ai-admin',
    path: '/ai-admin',
    label: 'AI 관리',
    i18n: 'aiAdmin',
    icon: 'Gauge',
    perm: 'AI.ADMIN',
    desc: 'AI 모델·사용자별 권한·사용량·사용 기록',
  },
  {
    key: 'dev-tools',
    path: '/dev-tools',
    label: '개발자 메뉴',
    i18n: 'devTools',
    icon: 'Code2',
    perm: 'AI.DEV',
    desc: 'AI가 쓸 수 있는 도구 전부 — 설명·입력값·권한·시험 실행',
  },
  {
    key: 'system-logs',
    path: '/system-logs',
    label: '시스템 로그',
    i18n: 'systemLogs',
    icon: 'ScrollText',
    perm: 'SYSTEM_LOG.READ',
    desc: '오류·경고 기록(오류 번호로 찾기)',
  },
  {
    key: 'access-logs',
    path: '/access-logs',
    label: '접근 기록',
    i18n: 'accessLogs',
    icon: 'ShieldCheck',
    perm: 'AUDIT.READ',
    desc: '누가 어떤 고객 정보를 열람·내려받았는지',
  },
  {
    key: 'dashboard-admin',
    path: '/dashboard-admin',
    label: '대시보드 관리',
    i18n: 'dashboardAdmin',
    icon: 'LayoutTemplate',
    perm: 'DASHBOARD.READ',
  },
];

const BY_KEY = new Map(MENU_CATALOG.map((m) => [m.key, m]));
export const menuDef = (key: string): MenuDef | undefined => BY_KEY.get(key);

/** 메뉴 구성 — 묶음(제목 + 메뉴 key 순서) 목록 */
export interface MenuGroup {
  label: string;
  items: string[];
}
export interface MenuLayout {
  groups: MenuGroup[];
}

/**
 * 사이드바의 고정 묶음과 순서 — 모든 사람이 같다(2026-12-31 결정).
 * 새 메뉴는 카탈로그에 넣고 여기 알맞은 자리에 한 번만 적는다.
 */
export const DEFAULT_MENU_LAYOUT: MenuLayout = {
  groups: [
    {
      label: '영업관리',
      items: [
        'callcenter',
        'leads',
        'toss',
        'partner-mgmt',
        'alliances',
        'exclusives',
        'branches',
        'chatbot',
        'campaigns',
      ],
    },
    {
      label: '작업관리',
      items: ['work-toss', 'closures', 'calendar', 'territory', 'tasks'],
    },
    { label: '고객관리', items: ['customers', 'support', 'smsHistory'] },
    { label: '정산관리', items: ['customer-settlement', 'branch-settlement', 'billing'] },
    { label: '자재관리', items: ['materials'] },
    { label: '통계관리', items: ['dashboard', 'hr', 'performance'] },
    { label: '상품관리', items: ['product-mgmt'] },
    {
      label: '환경설정',
      items: [
        'notices',
        'approvals',
        'ceo-approvals',
        'ai',
        'duties',
        'knowledge',
        'business-flow',
        'drive',
        'spaces',
        'leave',
        'attendance',
        'assets',
        'assign-rules',
        'extensions',
        'org-mgmt',
        'accounts',
        'menu-mgmt',
        'dashboard-admin',
        'agent-builder',
        'ai-admin',
        'dev-tools',
        'system-logs',
        'access-logs',
      ],
    },
  ],
};

/** 합쳐진 메뉴 — 예전 key는 새 메뉴로 바꿔 읽는다(저장된 메뉴 구성에서 사라지지 않게) */
const MENU_ALIAS: Record<string, string> = {
  franchise: 'branches',
  'franchise-leads': 'branches',
  'branch-cases': 'branches',
  'material-orders': 'branches',
  'b2b-crm': 'partner-mgmt',
  'payments-confirm': 'customer-settlement',
  settlements: 'customer-settlement',
};

/** 모르는 key·중복·빈 묶음 정리 */
export function normalizeLayout(layout: MenuLayout | null | undefined): MenuLayout {
  const seen = new Set<string>();
  const groups: MenuGroup[] = [];
  for (const g of layout?.groups ?? []) {
    const items = (g.items ?? [])
      .map((k) => MENU_ALIAS[k] ?? k)
      .filter((k) => BY_KEY.has(k) && !seen.has(k) && seen.add(k));
    const label =
      String(g.label ?? '')
        .trim()
        .slice(0, 30) || '메뉴';
    groups.push({ label, items });
  }
  return { groups };
}

export const layoutKeys = (l: MenuLayout): string[] => l.groups.flatMap((g) => g.items);

/** 고른 메뉴를 고정 묶음·순서로 놓는다(빈 묶음은 뺀다). 자리를 안 정한 메뉴는 마지막 묶음 끝에 */
export function fixedLayout(keys: Iterable<string>): MenuLayout {
  const want = new Set(keys);
  const placed = new Set(layoutKeys(DEFAULT_MENU_LAYOUT));
  const rest = MENU_CATALOG.map((m) => m.key).filter((k) => !placed.has(k));
  const last = DEFAULT_MENU_LAYOUT.groups.length - 1;
  return {
    groups: DEFAULT_MENU_LAYOUT.groups
      .map((g, i) => ({
        ...g,
        items: (i === last ? [...g.items, ...rest] : g.items).filter((k) => want.has(k)),
      }))
      .filter((g) => g.items.length > 0),
  };
}

/** 권한만으로 이 메뉴를 볼 수 있나(직원 연결 여부는 따지지 않음) */
export const menuPermitted = (m: MenuDef, can: (perm: string) => boolean) =>
  m.anyPerm ? m.anyPerm.some(can) : !m.perm || can(m.perm);

/** 권한으로 거른다 — can은 권한 코드 확인, isEmployee는 직원 연결 계정 여부 */
export function filterLayout(
  layout: MenuLayout,
  can: (perm: string) => boolean,
  isEmployee: boolean,
): MenuLayout {
  const visible = (k: string) => {
    const m = BY_KEY.get(k);
    if (!m) return false;
    if (m.selfService) return isEmployee || (!!m.perm && can(m.perm));
    return menuPermitted(m, can);
  };
  return {
    groups: layout.groups
      .map((g) => ({ ...g, items: g.items.filter(visible) }))
      .filter((g) => g.items.length > 0),
  };
}

/** 메뉴 구성의 적용 대상 종류 */
export type MenuTargetKind = 'ORG' | 'ROLE' | 'POSITION' | 'USER';
export const MENU_TARGET_LABEL: Record<MenuTargetKind, string> = {
  ORG: '소속',
  ROLE: '권한 그룹',
  POSITION: '직책',
  USER: '개인',
};
