// 사이드바 메뉴 카탈로그 + 메뉴 구성(레이아웃) — 화면·서버 공용.
//
// 메뉴가 보이는 조건은 두 겹이다.
//  1) 메뉴 구성에 들어 있어야 한다 — 관리자가 팀(조직)·권한 그룹·직책별로 '메뉴 구성'을 정의하고,
//     개인은 그 안에서 순서·묶음·숨김만 바꾼다.
//  2) 권한이 있어야 한다 — 구성에 있어도 권한이 없으면 안 보인다(구성은 '보여줄 것'이지 권한이 아니다).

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
  /** 메뉴 고르기 화면에서 묶어 보여 줄 분류 */
  category: string;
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
    category: '공통',
    desc: '권한 그룹에 지정된 대시보드',
  },
  {
    key: 'ai',
    path: '/ai',
    label: 'AI 에이전트',
    i18n: 'ai',
    icon: 'Bot',
    perm: 'AI.USE',
    category: '공통',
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
    category: '공통',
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
    category: '공통',
    desc: '담당자별 업무·요청·진행 상황',
  },
  {
    key: 'approvals',
    path: '/approvals',
    label: '결재함',
    i18n: 'approvals',
    icon: 'FileSignature',
    selfService: true,
    category: '공통',
    desc: '전자결재',
  },
  {
    key: 'duties',
    path: '/duties',
    label: '업무분장',
    i18n: 'duties',
    icon: 'ClipboardList',
    selfService: true,
    category: '공통',
    desc: '조직·직원별 역할과 맡은 업무 범위',
  },
  {
    key: 'knowledge',
    path: '/knowledge',
    label: '지식베이스',
    i18n: 'knowledge',
    icon: 'Network',
    selfService: true,
    category: '공통',
    desc: '회사 문서·지침·원칙 — AI가 일할 때 근거로 읽는다',
  },
  {
    key: 'toss',
    path: '/toss',
    label: '견적 토스',
    i18n: 'toss',
    icon: 'Route',
    perm: 'LEAD.TOSS',
    category: '운영',
    desc: '본사에 있는 상담 전 접수를 본사 플래너·가맹점에 넘기기',
  },
  {
    key: 'work-toss',
    path: '/work-toss',
    label: '작업 토스',
    i18n: 'workToss',
    icon: 'Truck',
    perm: 'LEAD.TOSS',
    category: '운영',
    desc: '본사가 상담해 계약금까지 들어온 건을 가맹점에 넘기기',
  },
  {
    key: 'assign-rules',
    path: '/assign-rules',
    label: '배정 관리',
    i18n: 'assignRules',
    icon: 'SlidersHorizontal',
    perm: 'LEAD.ASSIGN_RULE',
    category: '운영',
    desc: '자동 배정 시간·순서(평일·주말, 수도권·지방), 견적·작업 토스 규칙',
  },
  {
    key: 'territory',
    path: '/branch-territory',
    label: '담당 영역 지도',
    i18n: 'territory',
    icon: 'MapPinned',
    perm: 'ORG_UNIT.READ',
    category: '운영',
    desc: '시·군·구마다 담당 가맹점·본사 플래너를 지도에 보고 정하기',
  },
  {
    key: 'ceo-approvals',
    path: '/ceo-approvals',
    label: '대표 승인',
    i18n: 'ceoApprovals',
    icon: 'ShieldCheck',
    perm: 'DATA_ACCESS.APPROVE',
    category: '관리',
    desc: '1년 지난 데이터 열람·내보내기 요청 승인 · 토스 권한 줄 사람 정하기',
  },
  {
    key: 'business-flow',
    path: '/business-flow',
    label: '업무 흐름',
    i18n: 'businessFlow',
    icon: 'Route',
    selfService: true,
    category: '공통',
    desc: '이사 접수부터 정산까지 회사 업무 흐름도',
  },
  {
    key: 'spaces',
    path: '/spaces',
    label: '공간 예약',
    i18n: 'spaces',
    icon: 'DoorOpen',
    selfService: true,
    category: '공통',
    desc: '회의실·파티룸 등 공간 예약·대여',
  },
  {
    key: 'drive',
    path: '/drive',
    label: '드라이브',
    i18n: 'drive',
    icon: 'HardDrive',
    selfService: true,
    category: '공통',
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
    category: '공통',
  },
  {
    key: 'attendance',
    path: '/attendance',
    label: '근태',
    i18n: 'attendance',
    icon: 'CalendarClock',
    perm: 'ATTENDANCE.READ',
    selfService: true,
    category: '공통',
  },
  // 이사·고객 운영
  {
    key: 'callcenter',
    path: '/callcenter',
    label: '상담 콘솔',
    i18n: 'callcenter',
    icon: 'Headphones',
    perm: 'LEAD.CREATE',
    owns: ['/cs-settings'],
    category: '운영',
    desc: '고객관리부 콜 상담 — 자동 배분·아웃콜 콜백·바로 접수',
  },
  {
    key: 'smsHistory',
    path: '/sms-history',
    label: '문자 발송 내역',
    i18n: 'smsHistory',
    icon: 'MessageSquareText',
    perm: 'LEAD.CREATE',
    category: '운영',
    desc: '상담 콘솔에서 내가 보낸 문자(권한이 있으면 모든 상담원)',
  },
  {
    key: 'extensions',
    path: '/extensions',
    label: '내선 관리',
    i18n: 'extensions',
    icon: 'PhoneForwarded',
    perm: 'CS_CALL.EXTENSIONS',
    category: '운영',
    desc: '사무실 직원·부서 내선 — 상담 중 한 번에 돌려주기',
  },
  {
    key: 'leads',
    path: '/leads',
    label: '접수',
    i18n: 'leads',
    icon: 'Inbox',
    perm: 'LEAD.READ',
    owns: ['/estimates', '/contracts', '/work-orders'],
    category: '운영',
    desc: '접수 → 견적 → 계약 → 작업',
  },
  {
    key: 'closures',
    path: '/closures',
    label: '마감 캘린더',
    i18n: 'closures',
    icon: 'CalendarX2',
    perm: 'LEAD.READ',
    category: '운영',
    desc: '지점별 이사일 마감 보기·걸기 · 누가 바꿨는지 기록',
  },
  {
    key: 'chatbot',
    path: '/chatbot',
    label: '챗봇 상담',
    i18n: 'chatbot',
    icon: 'Bot',
    perm: 'LEAD.READ',
    category: '운영',
    desc: '홈페이지 챗봇 대화 내역 · 연락처·접수 연결',
  },
  {
    key: 'calendar',
    path: '/calendar',
    label: '캘린더',
    i18n: 'calendar',
    icon: 'CalendarDays',
    perm: 'WORK_ORDER.READ',
    category: '운영',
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
    category: '운영',
    desc: '고객 계약금·잔금 입금확인, 미수금, 월별 입금',
  },
  {
    key: 'support',
    path: '/support',
    label: '고객A/S',
    i18n: 'support',
    icon: 'LifeBuoy',
    perm: 'SUPPORT.READ',
    category: '운영',
    desc: 'CS상담·클레임·A/S',
  },
  {
    key: 'customers',
    path: '/customers',
    label: '고객관리',
    i18n: 'customers',
    icon: 'UserRound',
    perm: 'CUSTOMER.READ',
    category: '운영',
  },
  {
    key: 'alliances',
    path: '/alliances',
    label: '제휴·전속',
    i18n: 'alliances',
    icon: 'Handshake',
    perm: 'PARTNER.READ',
    category: '운영',
    desc: '제휴사(회원 이사·가맹점 배정)·전속 계약사(임직원 이사·본사 배정) 목록과 혜택',
  },
  {
    key: 'campaigns',
    path: '/campaigns',
    label: '마케팅',
    i18n: 'campaigns',
    icon: 'Send',
    perm: 'MARKETING.READ',
    category: '운영',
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
    category: '지점·가맹',
    desc: '가맹점(지점) 목록·계약·가맹비·관리 기록·발주·가맹 상담',
  },
  {
    key: 'branch-settlement',
    path: '/branch-settlement',
    label: '가맹점 정산',
    i18n: 'branchSettlement',
    icon: 'ReceiptText',
    perm: 'SETTLEMENT.READ',
    category: '지점·가맹',
    desc: '가맹점과 주고받은 돈 넣기 · 정산서 발행·보내기',
  },
  {
    key: 'materials',
    path: '/materials',
    label: '자재/재고',
    i18n: 'materials',
    icon: 'Package',
    perm: 'MATERIAL.READ',
    category: '지점·가맹',
  },
  // 정산·경영
  {
    key: 'billing',
    path: '/billing',
    label: '청구·마진',
    i18n: 'billing',
    icon: 'Receipt',
    perm: 'BILLING.READ',
    category: '정산·경영',
  },
  {
    key: 'hr',
    path: '/hr',
    label: '인사·성과',
    i18n: 'hr',
    icon: 'Award',
    perm: 'HR.READ',
    category: '정산·경영',
  },
  {
    key: 'performance',
    path: '/performance',
    label: '성과 평가',
    i18n: 'performance',
    icon: 'Hexagon',
    perm: 'HR.READ',
    category: '정산·경영',
  },
  {
    key: 'assets',
    path: '/assets',
    label: '계약·자산 관리',
    i18n: 'assets',
    icon: 'Landmark',
    perm: 'ASSET.READ',
    category: '정산·경영',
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
    category: '기준정보',
    desc: '상품·이사물품·공통코드',
  },
  {
    key: 'partner-mgmt',
    path: '/partner-mgmt',
    label: '거래처 관리',
    i18n: 'partnerMgmt',
    icon: 'Handshake',
    perm: 'PARTNER.READ',
    // 탭마다 권한이 달라 그중 하나만 있어도 보인다(거래처·가격 조건·기업 영업)
    anyPerm: ['PARTNER.READ', 'PRICE_CONDITION.READ', 'B2B_CRM.READ'],
    owns: ['/b2b-crm'],
    category: '기준정보',
    desc: '거래처(외주·기업 고객 등)·가격 조건·기업 영업(기업 이사 고객관리)',
  },
  {
    key: 'org-mgmt',
    path: '/org-mgmt',
    label: '조직관리',
    i18n: 'orgMgmt',
    icon: 'Building2',
    perm: 'ORG_UNIT.READ',
    owns: ['/org-units'],
    category: '시스템',
  },
  {
    key: 'accounts',
    path: '/accounts',
    label: '계정·권한',
    i18n: 'accounts',
    icon: 'ShieldCheck',
    perm: 'USER.READ',
    category: '시스템',
  },
  {
    key: 'menu-mgmt',
    path: '/menu-mgmt',
    label: '메뉴 관리',
    i18n: 'menuMgmt',
    icon: 'PanelsTopLeft',
    perm: 'MENU.READ',
    category: '시스템',
    desc: '팀·권한 그룹별 사이드바 메뉴 구성',
  },
  {
    key: 'agent-builder',
    path: '/agent-builder',
    label: 'Agent Builder',
    i18n: 'aiAgents',
    icon: 'Workflow',
    perm: 'AI.MANAGE',
    category: '시스템',
  },
  {
    key: 'ai-admin',
    path: '/ai-admin',
    label: 'AI 관리',
    i18n: 'aiAdmin',
    icon: 'Gauge',
    perm: 'AI.ADMIN',
    category: '시스템',
    desc: 'AI 모델·사용자별 권한·사용량·사용 기록',
  },
  {
    key: 'dev-tools',
    path: '/dev-tools',
    label: '개발자 메뉴',
    i18n: 'devTools',
    icon: 'Code2',
    perm: 'AI.DEV',
    category: '시스템',
    desc: 'AI가 쓸 수 있는 도구 전부 — 설명·입력값·권한·시험 실행',
  },
  {
    key: 'system-logs',
    path: '/system-logs',
    label: '시스템 로그',
    i18n: 'systemLogs',
    icon: 'ScrollText',
    perm: 'SYSTEM_LOG.READ',
    category: '시스템',
    desc: '오류·경고 기록(오류 번호로 찾기)',
  },
  {
    key: 'access-logs',
    path: '/access-logs',
    label: '접근 기록',
    i18n: 'accessLogs',
    icon: 'ShieldCheck',
    perm: 'AUDIT.READ',
    category: '시스템',
    desc: '누가 어떤 고객 정보를 열람·내려받았는지',
  },
  {
    key: 'dashboard-admin',
    path: '/dashboard-admin',
    label: '대시보드 관리',
    i18n: 'dashboardAdmin',
    icon: 'LayoutTemplate',
    perm: 'DASHBOARD.READ',
    category: '시스템',
  },
];

export const MENU_CATEGORIES = [
  '공통',
  '운영',
  '지점·가맹',
  '정산·경영',
  '기준정보',
  '시스템',
] as const;

const BY_KEY = new Map(MENU_CATALOG.map((m) => [m.key, m]));
export const menuDef = (key: string): MenuDef | undefined => BY_KEY.get(key);

/** 메뉴 구성 — 묶음(제목 + 메뉴 key 순서) 목록 */
export interface MenuGroup {
  label: string;
  items: string[];
  /** 처음엔 접어 둔다(그 묶음 화면에 있으면 펼친다) */
  collapsed?: boolean;
}
export interface MenuLayout {
  groups: MenuGroup[];
}
/** 개인 설정 — 구성 + 숨긴 메뉴 */
export interface PersonalMenuLayout extends MenuLayout {
  hidden: string[];
}

/** 아무 구성도 걸리지 않을 때(그리고 슈퍼관리자) 쓰는 전체 메뉴 */
export const DEFAULT_MENU_LAYOUT: MenuLayout = {
  groups: [
    {
      label: '운영',
      items: [
        'dashboard',
        'ai',
        'callcenter',
        'smsHistory',
        'chatbot',
        'extensions',
        'leads',
        'toss',
        'work-toss',
        'assign-rules',
        'closures',
        'territory',
        'calendar',
        'customer-settlement',
        'support',
        'campaigns',
      ],
    },
    {
      label: '내 업무',
      items: [
        'notices',
        'tasks',
        'duties',
        'knowledge',
        'business-flow',
        'approvals',
        'drive',
        'spaces',
        'leave',
        'attendance',
      ],
    },
    {
      label: '관리',
      items: [
        'customers',
        'alliances',
        'product-mgmt',
        'partner-mgmt',
        'org-mgmt',
        'accounts',
        'menu-mgmt',
        'agent-builder',
        'ai-admin',
        'dev-tools',
        'dashboard-admin',
        'system-logs',
        'access-logs',
        'ceo-approvals',
      ],
    },
    {
      label: '가맹',
      items: ['branches', 'branch-settlement', 'materials'],
    },
    {
      label: '정산',
      items: ['billing', 'hr', 'performance', 'assets'],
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
    groups.push({ label, items, ...(g.collapsed ? { collapsed: true } : {}) });
  }
  return { groups };
}

export const layoutKeys = (l: MenuLayout): string[] => l.groups.flatMap((g) => g.items);

/**
 * 여러 구성을 하나로 — 앞(우선순위 높은) 구성의 묶음·순서를 따르고, 뒤 구성에만 있는 메뉴는
 * 같은 이름의 묶음 끝에(없으면 새 묶음으로) 붙인다.
 */
export function mergeLayouts(layouts: MenuLayout[]): MenuLayout {
  const out: MenuGroup[] = [];
  const seen = new Set<string>();
  for (const l of layouts) {
    for (const g of l.groups) {
      const fresh = g.items.filter((k) => !seen.has(k));
      if (!fresh.length) continue;
      fresh.forEach((k) => seen.add(k));
      const same = out.find((x) => x.label === g.label);
      if (same) same.items.push(...fresh);
      else out.push({ ...g, items: fresh });
    }
  }
  return { groups: out };
}

/**
 * 개인 설정을 기준 구성 위에 얹는다.
 * - 기준에 없는 메뉴는 개인 설정에 있어도 버린다(관리자가 뺀 메뉴).
 * - 개인이 숨긴 메뉴는 뺀다.
 * - 기준에 새로 생긴 메뉴(개인 설정 이후 관리자가 추가)는 기준 묶음 이름의 끝에 붙인다.
 */
export function applyPersonal(
  base: MenuLayout,
  personal: PersonalMenuLayout | null | undefined,
  /** 개인이 꺼내 쓸 수 있는 메뉴(기본 = 기준 구성의 메뉴). 슈퍼관리자는 카탈로그 전체 */
  allowedKeys?: string[],
): MenuLayout {
  if (!personal) return base;
  const allowed = new Set(allowedKeys ?? layoutKeys(base));
  const hidden = new Set(personal.hidden ?? []);
  const own = normalizeLayout({
    groups: personal.groups.map((g) => ({
      ...g,
      items: g.items.filter((k) => allowed.has(k) && !hidden.has(k)),
    })),
  });
  const placed = new Set([...layoutKeys(own), ...hidden]);
  const rest: MenuLayout = {
    groups: base.groups.map((g) => ({ ...g, items: g.items.filter((k) => !placed.has(k)) })),
  };
  // 개인 묶음은 비어 있어도 남긴다(사용자가 만든 빈 묶음) — 화면에서 빈 묶음은 그리지 않는다
  return {
    groups: mergeLayouts([own, rest]).groups.concat(own.groups.filter((g) => !g.items.length)),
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
