// ── 업무분장(역할·업무 범위) · 성과 평가(조직·개인 KPI) ──
// 업무분장: 조직마다 맡은 일(업무 항목)과 주·부 담당자를 정해 둔다. 작업관리(칸반)는 그 항목에 이어 붙여 '지금 하는 일'을 센다.
// 성과 평가: 조직·개인마다 지표 3~8개를 골라 목표를 정하고, 기간(분기) 실적으로 달성률·종합 점수·등급을 낸다.
//   자동 지표는 ERP 기록(계약·입금·작업·작업관리·근태)에서 계산, 직접 지표는 인사팀이 실적을 넣는다.

/** 업무 주기 */
export const DUTY_CYCLES = ['ALWAYS', 'DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'ADHOC'] as const;
export type DutyCycle = (typeof DUTY_CYCLES)[number];
export const DUTY_CYCLE_LABEL: Record<DutyCycle, string> = {
  ALWAYS: '상시',
  DAILY: '매일',
  WEEKLY: '매주',
  MONTHLY: '매월',
  QUARTERLY: '분기',
  ADHOC: '수시',
};

/** 업무분장 한 줄(화면용) */
export interface DutyView {
  id: string;
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  description: string | null;
  ownerEmpId: string | null;
  ownerName: string | null;
  backupEmpId: string | null;
  backupName: string | null;
  cycle: DutyCycle;
  tool: string | null;
  linkUrl: string | null;
  sortOrder: number;
  /** 이 항목에 이어진 작업관리 중 아직 안 끝난 것(할 일·진행 중·보류) */
  openTasks: number;
  /** 이 항목에 이어진 작업관리 중 진행 중 */
  inProgress: number;
}

// ── 성과 지표 ──

export const KPI_SCOPES = ['ORG', 'EMPLOYEE'] as const;
export type KpiScope = (typeof KPI_SCOPES)[number];

/** 자동 지표 — ERP 기록에서 기간 실적을 계산한다 */
export const KPI_AUTO_KEYS = [
  'CONTRACT_REVENUE',
  'CONTRACT_COUNT',
  'PAID_REVENUE',
  'DONE_COUNT',
  'TASK_COMPLETION',
  'TASK_ON_TIME',
  'ATTENDANCE',
  'LEAD_COUNT',
  'ESTIMATE_COUNT',
  'ESTIMATE_CONVERSION',
  'CALL_HANDLED',
  'CALL_TO_LEAD',
  'OUTCALL_DONE',
  'AS_HANDLED',
  'CRM_NEW',
  'PARTNER_NEW',
  'PARTNER_LEADS',
] as const;
export type KpiAutoKey = (typeof KPI_AUTO_KEYS)[number];
/** 회사 전체로만 셀 수 있는 지표(담당자가 기록에 없다) — 팀 공동 지표로 보이고, 개인에게는 넘기지 않는다 */
export const KPI_COMPANY_KEYS: readonly KpiAutoKey[] = ['PARTNER_NEW', 'PARTNER_LEADS'];

export interface KpiCatalogItem {
  key: KpiAutoKey;
  label: string;
  /** 차트 축 이름(짧게) */
  short: string;
  unit: string;
  /** 어디서 세는지 */
  source: string;
  /** 처음 고를 때 넣어 줄 목표(분기) */
  defaultTarget: number;
}

export const KPI_CATALOG: KpiCatalogItem[] = [
  {
    key: 'CONTRACT_REVENUE',
    label: '계약 매출',
    short: '매출',
    unit: '원',
    source: '서명된 계약 금액 — 조직은 계약 지점(하위 포함), 개인은 견적 담당',
    defaultTarget: 30_000_000,
  },
  {
    key: 'CONTRACT_COUNT',
    label: '계약 건수',
    short: '계약',
    unit: '건',
    source: '서명된 계약 수 — 조직은 계약 지점, 개인은 견적 담당',
    defaultTarget: 15,
  },
  {
    key: 'PAID_REVENUE',
    label: '입금액',
    short: '입금',
    unit: '원',
    source: '입금 확인된 금액 — 계약의 지점·견적 담당 기준',
    defaultTarget: 30_000_000,
  },
  {
    key: 'DONE_COUNT',
    label: '작업 완료',
    short: '작업',
    unit: '건',
    source: '완료된 작업 — 조직은 작업 지점, 개인은 배정된 작업',
    defaultTarget: 15,
  },
  {
    key: 'TASK_COMPLETION',
    label: '업무 완료율',
    short: '완료율',
    unit: '%',
    source: '작업관리 업무 중 기간 안에 기한이 있는(기한 없으면 기간 안에 만든) 일의 완료 비율',
    defaultTarget: 90,
  },
  {
    key: 'TASK_ON_TIME',
    label: '기한 준수율',
    short: '기한',
    unit: '%',
    source: '기한이 있는 완료 업무 중 기한 안에 끝낸 비율',
    defaultTarget: 90,
  },
  {
    key: 'ATTENDANCE',
    label: '정시 출근율',
    short: '근태',
    unit: '%',
    source: '출근 기록이 있는 날 중 지각하지 않은 날의 비율(근무시간 설정 기준)',
    defaultTarget: 95,
  },
  {
    key: 'LEAD_COUNT',
    label: '접수 건수',
    short: '접수',
    unit: '건',
    source: '기간에 등록된 접수 — 지점은 접수 지점, 본사 부서는 담당자 기준',
    defaultTarget: 60,
  },
  {
    key: 'ESTIMATE_COUNT',
    label: '견적 건수',
    short: '견적',
    unit: '건',
    source: '기간에 만든 견적 — 지점은 견적 지점, 본사 부서·개인은 견적 담당(방문 견적)',
    defaultTarget: 45,
  },
  {
    key: 'ESTIMATE_CONVERSION',
    label: '견적→계약 전환율',
    short: '전환',
    unit: '%',
    source: '기간에 만든 견적 중 서명된 계약으로 이어진 비율',
    defaultTarget: 40,
  },
  {
    key: 'CALL_HANDLED',
    label: '상담 콜 처리',
    short: '콜',
    unit: '건',
    source: '콜센터 접수에서 끝낸 콜 — 상담원 기준',
    defaultTarget: 600,
  },
  {
    key: 'CALL_TO_LEAD',
    label: '전화→접수 전환율',
    short: '콜전환',
    unit: '%',
    source: '끝낸 콜 중 접수를 등록한 비율',
    defaultTarget: 30,
  },
  {
    key: 'OUTCALL_DONE',
    label: '아웃콜(콜백) 처리',
    short: '아웃콜',
    unit: '건',
    source: '부재중·콜백 대기에서 다시 걸어 끝낸 콜 — 상담원 기준',
    defaultTarget: 150,
  },
  {
    key: 'AS_HANDLED',
    label: 'A/S·CS 처리',
    short: 'A/S',
    unit: '건',
    source: '기간에 접수돼 해결·종료된 A/S·CS — 지점은 접수 지점, 본사 부서·개인은 담당자',
    defaultTarget: 60,
  },
  {
    key: 'CRM_NEW',
    label: 'CRM 업체 등록',
    short: 'CRM',
    unit: '건',
    source: '가맹·기업영업 CRM에 새로 넣은 업체 — 등록한 사람 기준',
    defaultTarget: 30,
  },
  {
    key: 'PARTNER_NEW',
    label: '제휴·전속 계약',
    short: '제휴계약',
    unit: '건',
    source: '기간에 새로 등록한 제휴사·전속 계약사(회사 전체 — 팀 공동 지표)',
    defaultTarget: 6,
  },
  {
    key: 'PARTNER_LEADS',
    label: '제휴·전속 접수',
    short: '제휴접수',
    unit: '건',
    source: '제휴사·전속 계약사를 통해 들어온 접수(회사 전체 — 팀 공동 지표)',
    defaultTarget: 30,
  },
];
export const KPI_CATALOG_BY_KEY: Record<string, KpiCatalogItem> = Object.fromEntries(
  KPI_CATALOG.map((m) => [m.key, m]),
);
export const isKpiAutoKey = (k: string): k is KpiAutoKey =>
  (KPI_AUTO_KEYS as readonly string[]).includes(k);

export const KPI_MIN_METRICS = 3;
export const KPI_MAX_METRICS = 8;

/** 저장되는 지표 한 줄 — 직접 지표는 key가 'custom:…'이고 이름·단위를 함께 둔다 */
export interface KpiMetricConfig {
  key: string;
  label?: string;
  unit?: string;
  target: number;
  /** 종합 점수 가중치(1~10) */
  weight: number;
}

/** 계산된 지표 한 줄 */
export interface KpiResolved {
  key: string;
  label: string;
  short: string;
  unit: string;
  auto: boolean;
  source: string;
  target: number;
  weight: number;
  /** 실적 — 계산할 자료가 없거나(자동) 아직 넣지 않았으면(직접) null */
  actual: number | null;
  /** 목표 대비 달성률 %(상한 없음). 실적이 없으면 null */
  achievement: number | null;
}

export interface KpiResult {
  scope: KpiScope;
  id: string;
  name: string;
  /** 조직: 조직 종류 · 개인: 직책 */
  sub: string | null;
  /** 개인: 소속 조직 */
  orgUnitId: string | null;
  orgUnitName: string | null;
  memberCount?: number;
  /** 'OWN'(직접 정함) | 'ORG'(소속 조직 것을 따름) | 'DEFAULT'(기본 구성) */
  source: 'OWN' | 'ORG' | 'DEFAULT';
  metrics: KpiResolved[];
  /** 종합 점수 0~100 — 지표별 달성률(100 상한)의 가중 평균, 실적 없는 지표는 뺀다 */
  score: number | null;
  grade: KpiGrade | null;
  note: string | null;
}

export const KPI_GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
export type KpiGrade = (typeof KPI_GRADES)[number];
export function kpiGrade(score: number): KpiGrade {
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

/** 지표들로 종합 점수 — 달성률은 100에서 자른다(한 지표가 넘쳐도 다른 지표 부족을 덮지 않게) */
export function kpiScore(metrics: Pick<KpiResolved, 'achievement' | 'weight'>[]): number | null {
  const used = metrics.filter((m) => m.achievement !== null && m.weight > 0);
  const w = used.reduce((s, m) => s + m.weight, 0);
  if (!w) return null;
  return Math.round(used.reduce((s, m) => s + Math.min(100, m.achievement ?? 0) * m.weight, 0) / w);
}

/** 평가 기간 — 분기 'YYYY-Qn' */
export function kpiPeriodOf(d = new Date()): string {
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
}
/** 분기의 시작일·다음 분기 시작일('YYYY-MM-DD') */
export function kpiPeriodRange(period: string): { from: string; to: string } | null {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (!m) return null;
  const y = Number(m[1]);
  const q = Number(m[2]);
  const pad = (n: number) => String(n).padStart(2, '0');
  const from = `${y}-${pad((q - 1) * 3 + 1)}-01`;
  const to = q === 4 ? `${y + 1}-01-01` : `${y}-${pad(q * 3 + 1)}-01`;
  return { from, to };
}
/** 고를 수 있는 기간 — 이번 분기부터 거꾸로 n개 */
export function kpiPeriodOptions(n = 6, now = new Date()): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  let y = now.getFullYear();
  let q = Math.floor(now.getMonth() / 3) + 1;
  for (let i = 0; i < n; i++) {
    out.push({ value: `${y}-Q${q}`, label: `${y}년 ${q}분기` });
    q -= 1;
    if (q === 0) {
      q = 4;
      y -= 1;
    }
  }
  return out;
}
