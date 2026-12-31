// 통인 WORKS 공유 타입/상수 — 프론트(web)와 백엔드(api)가 함께 사용.

/** 제품 이름 — 사이드바·로그인·브라우저 탭·내려받는 파일에 쓴다 */
export const PRODUCT_NAME = '통인 WORKS';
// 설계노트의 도메인 개념과 1:1 (서비스라인·산정방식·상태·처리구분).

// 조직 유형 (그룹사 > 법인/브랜드 > 본사 부서·지점). 외부업체(전속·제휴·기업고객)는 조직이 아니라 거래처(Partner)다
// TF = 여러 부서 사람이 겸직(추가 소속)으로 모이는 팀 — 주 소속은 원래 부서에 두고 TF에 함께 속한다
export const ORG_UNIT_TYPES = ['GROUP', 'COMPANY', 'DEPT', 'TF', 'BRANCH'] as const;
export type OrgUnitType = (typeof ORG_UNIT_TYPES)[number];
export const ORG_UNIT_TYPE_LABEL: Record<OrgUnitType, string> = {
  GROUP: '그룹사',
  COMPANY: '법인/브랜드',
  DEPT: '본사·부서',
  TF: 'TF·프로젝트팀',
  BRANCH: '지점',
};

export const SERVICE_LINES = ['MOVING', 'LIVING', 'CARE', 'B2B_MOVING', 'GENERAL'] as const;
export type ServiceLine = (typeof SERVICE_LINES)[number];
export const SERVICE_LINE_LABEL: Record<ServiceLine, string> = {
  MOVING: '이사',
  LIVING: '리빙',
  CARE: '케어',
  B2B_MOVING: '기업이전',
  GENERAL: '일반',
};

export const PRICING_METHODS = ['CBM', 'COST_PLUS', 'FLAT', 'PYEONG'] as const;
export type PricingMethod = (typeof PRICING_METHODS)[number];
export const PRICING_METHOD_LABEL: Record<PricingMethod, string> = {
  CBM: 'CBM(물량) 기준',
  COST_PLUS: '원가적상식',
  FLAT: '정액',
  PYEONG: '평수 기준',
};

// 거래처 유형 / 가격조건 할인 유형 (FND-09 카탈로그)
export const PARTNER_TYPES = ['AFFILIATE', 'EXCLUSIVE', 'OUTSOURCE', 'B2B_CLIENT'] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];
export const PARTNER_TYPE_LABEL: Record<PartnerType, string> = {
  AFFILIATE: '제휴',
  EXCLUSIVE: '전속',
  OUTSOURCE: '외주(작업)',
  B2B_CLIENT: 'B2B 고객',
};

/** 제휴·전속 계약 상태 */
export const PARTNER_CONTRACT_STATUSES = ['ACTIVE', 'AUTO_RENEW', 'NEW', 'ENDED'] as const;
export type PartnerContractStatus = (typeof PARTNER_CONTRACT_STATUSES)[number];
export const PARTNER_CONTRACT_STATUS_LABEL: Record<PartnerContractStatus, string> = {
  ACTIVE: '진행중',
  AUTO_RENEW: '자동연장',
  NEW: '신규',
  ENDED: '종료',
};

/**
 * 이사 구분 — 접수에 걸린 업체로 정해진다.
 * 제휴이사: 제휴사 회원(공제회·복지몰 등) — 본사·가맹점 모두 배정. 전속이사: 전속 계약사 임직원 — 본사에서만 배정.
 */
export const MOVE_KINDS = ['GENERAL', 'AFFILIATE', 'EXCLUSIVE'] as const;
export type MoveKind = (typeof MOVE_KINDS)[number];
export const MOVE_KIND_LABEL: Record<MoveKind, string> = {
  GENERAL: '일반이사',
  AFFILIATE: '제휴이사',
  EXCLUSIVE: '전속이사',
};
export const moveKindOf = (partnerType: string | null | undefined): MoveKind =>
  partnerType === 'AFFILIATE' ? 'AFFILIATE' : partnerType === 'EXCLUSIVE' ? 'EXCLUSIVE' : 'GENERAL';

export const DISCOUNT_TYPES = ['RATE', 'AMOUNT', 'FIXED_PRICE'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

// 접수→완료 상태머신 (설계노트 부록 D-4)
export const LEAD_STATUS = [
  'RECEIVED', // 접수완료
  'CONSULT_TOSS', // 견적토스
  'QUOTED', // 견적완료(미계약)
  'CONTRACT_PENDING', // 계약미승인 — 서명·계약금은 들어왔고 본사 승인 전
  'CONTRACTED', // 계약(본사 승인)
  'WORK_TOSS', // 작업토스(작업팀에 넘김 — 이사 당일까지)
  'DONE', // 완료
  'CANCELED', // 취소
  'UNCLOSED', // 옛 미종결 — 옛 CS에서 이사일이 지나도록 완료·취소로 닫지 않은 접수(옮길 때만 붙는다)
] as const;
export type LeadStatus = (typeof LEAD_STATUS)[number];
/** 진행상태 라벨 — 화면과 견적서 문서가 같은 표기를 쓰도록 공용으로 둔다 */
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  RECEIVED: '접수',
  CONSULT_TOSS: '견적토스',
  QUOTED: '계약미승인', // 화면에서는 '계약미승인'과 한 단계로 본다(견적서 발송 ~ 본사 승인 전)
  CONTRACT_PENDING: '계약미승인',
  CONTRACTED: '계약',
  WORK_TOSS: '작업토스',
  DONE: '작업완료',
  CANCELED: '취소',
  UNCLOSED: '옛 미종결',
};

/** 더 할 일이 없는 접수 — 진행 중 목록·할 일에서 뺀다 */
export const CLOSED_LEAD_STATUS: LeadStatus[] = ['DONE', 'CANCELED', 'UNCLOSED'];

// 리드 상태머신: 허용 전이만 가능 (부록 D-4). CANCELED는 종료 전 어디서든 가능.
export const LEAD_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  // 견적토스 = 본사가 지점(가맹점)에 상담을 넘김(예전 '상담배정'과 같은 단계라 합쳤다)
  RECEIVED: ['CONSULT_TOSS', 'CANCELED'],
  CONSULT_TOSS: ['QUOTED', 'CANCELED'],
  QUOTED: ['CONTRACT_PENDING', 'CANCELED'],
  CONTRACT_PENDING: ['CONTRACTED', 'CANCELED'],
  CONTRACTED: ['WORK_TOSS', 'CANCELED'],
  // 작업팀이 현장에서 '완료'를 누르면 바로 작업완료(접수에는 '작업중' 단계를 두지 않는다)
  WORK_TOSS: ['DONE', 'CANCELED'],
  DONE: [],
  CANCELED: [],
  // 실제로는 끝났거나 취소된 건을 바로잡거나, 다시 진행할 때
  UNCLOSED: ['RECEIVED', 'DONE', 'CANCELED'],
};

export function canTransition(from: LeadStatus, to: LeadStatus): boolean {
  return LEAD_TRANSITIONS[from]?.includes(to) ?? false;
}

// 품목 처리구분 — 현장 견적 실무의 6종(운반/폐기/하역/경유/방치/업체).
export const HANDLING = ['CARRY', 'DISPOSE', 'UNLOAD', 'VIA', 'LEAVE', 'VENDOR'] as const;
export type Handling = (typeof HANDLING)[number];
/** 화면·문서 공용 라벨 */
export const HANDLING_LABEL: Record<Handling, string> = {
  CARRY: '운반',
  DISPOSE: '폐기',
  UNLOAD: '하역', // 내려만 주고 이사짐으로 싣지 않는 짐 — 폐기물량으로 집계
  VIA: '경유', // 목적지 전에 다른 곳에 들르는 짐
  LEAVE: '방치', // 두고 가는 짐 — 물량에 넣지 않는다
  VENDOR: '업체', // 다른 업체가 처리 — 물량에 넣지 않는다
};

/**
 * 처리방법은 데이터(handling_method)로 관리하고, 각 처리방법이 물량의 어느 칸에 들어가는지(bucket)를 정한다.
 * 위 HANDLING·HANDLING_LABEL은 기본 6종(처음 데이터와 같음) — 처리방법 목록을 못 받았을 때의 기본값.
 */
export const HANDLING_BUCKETS = ['MOVING', 'TRANSIT', 'DISCARD', 'EXCLUDED'] as const;
export type HandlingBucket = (typeof HANDLING_BUCKETS)[number];
export const HANDLING_BUCKET_LABEL: Record<HandlingBucket, string> = {
  MOVING: '이사물량',
  TRANSIT: '경유물량',
  DISCARD: '폐기물량',
  EXCLUDED: '물량 제외',
};
export const DEFAULT_HANDLING_BUCKET: Record<string, HandlingBucket> = {
  CARRY: 'MOVING',
  VIA: 'TRANSIT',
  DISPOSE: 'DISCARD',
  UNLOAD: 'DISCARD',
  LEAVE: 'EXCLUDED',
  VENDOR: 'EXCLUDED',
};

/** 이사물량을 무엇으로 견적하나 — 부피(CBM) 또는 무게(톤) */
export const VOLUME_UNITS = ['CBM', 'TON'] as const;
export type VolumeUnit = (typeof VOLUME_UNITS)[number];
export const VOLUME_UNIT_LABEL: Record<VolumeUnit, string> = { CBM: 'CBM', TON: '톤' };

/**
 * 물량 요약 — 이사물량 / 경유물량 / 폐기물량. '물량 제외' 처리방법은 넣지 않는다.
 * CBM 견적은 물품마다 적은 CBM을 더하고, 톤 견적은 물품 '수량'을 더한다(톤은 합계에서 한 번만 적는다 — Estimate.totalTon).
 */
export interface VolumeSummary {
  moving: number;
  transit: number;
  discard: number;
  total: number;
}
type Num = number | string | { toString(): string } | null | undefined;
export function summarizeVolume(
  lines: { cbm?: Num; qty?: Num; handling: string }[],
  opts: { unit?: VolumeUnit; buckets?: Record<string, string> } = {},
): VolumeSummary {
  const buckets = opts.buckets ?? DEFAULT_HANDLING_BUCKET;
  let moving = 0;
  let transit = 0;
  let discard = 0;
  for (const l of lines) {
    const v = Number(opts.unit === 'TON' ? (l.qty ?? 1) : l.cbm) || 0;
    const b = buckets[l.handling] ?? DEFAULT_HANDLING_BUCKET[l.handling];
    if (b === 'MOVING') moving += v;
    else if (b === 'TRANSIT') transit += v;
    else if (b === 'DISCARD') discard += v;
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    moving: r(moving),
    transit: r(transit),
    discard: r(discard),
    total: r(moving + transit + discard),
  };
}

/**
 * 부가세 — '포함'이면 공급가(이사비용 + 옵션)의 10%를 총비용에 더한다. 불포함이면 null.
 * 공급가도 구분도 그대로면 저장된 값을 둔다(금액을 건드리지 않은 저장이 옛 계약 금액을 바꾸지 않게).
 */
export function nextVatAmount(
  cur: { mode: string; vat: number | null; supply: number },
  next: { mode: string; supply: number },
): number | null {
  if (next.mode !== 'INCLUDED') return null;
  if (cur.mode === 'INCLUDED' && cur.supply === next.supply) return cur.vat;
  return Math.round(next.supply * 0.1);
}

/** 견적 물품정보에 내려주는 이사물량 카탈로그(방 틀·물품 사전·처리방법) */
export interface MoveItemDef {
  id: string;
  name: string;
  nameEng: string | null;
  category: string;
  cbm: string | number | null;
  ton: string | number | null;
}
export interface RoomTemplateDef {
  id: string;
  code: string;
  name: string;
  nameEng: string | null;
  /** 견적표 '기타' 칸 수 — 목록 밖 물품은 기타N 칸에 메모(품목명)와 함께 적는다 */
  extraSlots: number;
  itemIds: string[];
}
export interface HandlingDef {
  code: string;
  name: string;
  bucket: HandlingBucket;
  isActive: boolean;
}
export interface MoveCatalog {
  rooms: RoomTemplateDef[];
  items: MoveItemDef[];
  handlings: HandlingDef[];
}

/** 상품 구성(가정이사 등)에서 상품의 역할 */
export const BUNDLE_ROLES = ['REQUIRED', 'DEFAULT', 'OPTIONAL'] as const;
export type BundleRole = (typeof BUNDLE_ROLES)[number];
export const BUNDLE_ROLE_LABEL: Record<BundleRole, string> = {
  REQUIRED: '필수',
  DEFAULT: '기본선택',
  OPTIONAL: '선택',
};

/**
 * 견적 옵션 — 견적서 3단계(옵션선택)에서 고르는 항목.
 * 목록 원본은 상품관리 '옵션' 탭(addon_service)이다. 여기에는 화면 묶음과 표기 규칙만 둔다.
 * 가격은 견적마다 견적사원이 입력한다(현장 조건마다 달라서). 카탈로그 가격은 참고 기본가.
 */
export const ESTIMATE_OPTION_GROUPS = ['LADDER', 'LIVING', 'ASSEMBLY', 'ETC'] as const;
export type EstimateOptionGroup = (typeof ESTIMATE_OPTION_GROUPS)[number];
export const ESTIMATE_OPTION_GROUP_LABEL: Record<EstimateOptionGroup, string> = {
  LADDER: '사다리차 서비스',
  LIVING: '리빙 서비스',
  ASSEMBLY: '분해 · 설치',
  ETC: '기타',
};
export interface OptionVariant {
  value: string;
  label: string;
}
/** 견적 화면에 내려주는 옵션 한 줄(카탈로그 행) */
export interface EstimateOptionDef {
  id: string;
  code: string;
  name: string;
  groupCode: EstimateOptionGroup;
  variants: OptionVariant[] | null;
  hasDate: boolean;
  hasNote: boolean;
  price: string | number | null;
  isActive: boolean;
  /** VOLUME = 이사물량(물품정보로 견적) | SERVICE */
  kind: 'VOLUME' | 'SERVICE';
  /** 이 견적의 상품 구성에서의 역할. null이면 구성 밖 — '추가 상품'으로만 고를 수 있다 */
  role: BundleRole | null;
  /** 구성에서 정한 단가(없으면 price). 이사물량이면 CBM·톤당 단가 */
  bundlePrice: string | number | null;
}
/** 견적서·목록에 쓰는 옵션 표기 — "입주청소서비스(프리미엄)", "일반 장롱 분해·설치" */
export function optionLabel(
  def: { name: string; groupCode: string; variants?: OptionVariant[] | null },
  variant?: string | null,
): string {
  const v = def.variants?.find((x) => x.value === variant)?.label;
  if (!v) return def.name;
  return def.groupCode === 'ASSEMBLY' ? `${def.name} ${v}` : `${def.name}(${v})`;
}

// EST: 작업조건(전/후) — 짐을 내리고 올리는 방법. 견적 단가·인원 산정의 근거가 된다.
export const ACCESS_METHODS = ['NONE', 'LADDER', 'ELEVATOR', 'STAIRS', 'ETC'] as const;
export type AccessMethod = (typeof ACCESS_METHODS)[number];
export const ACCESS_LABEL: Record<AccessMethod, string> = {
  NONE: '선택안함',
  LADDER: '사다리차',
  ELEVATOR: '엘리베이터',
  STAIRS: '계단',
  ETC: '기타',
};

// OPS: 현장 작업 사진 — 작업 전·후 상태와 파손·하자를 남겨 분쟁·클레임에 대비한다.
export const WORK_PHOTO_KINDS = ['BEFORE', 'AFTER', 'DAMAGE', 'ETC'] as const;
export type WorkPhotoKind = (typeof WORK_PHOTO_KINDS)[number];
export const WORK_PHOTO_KIND_LABEL: Record<WorkPhotoKind, string> = {
  BEFORE: '작업 전',
  AFTER: '작업 후',
  DAMAGE: '파손·하자',
  ETC: '기타',
};
/** 사진 한 장 최대 크기(원본 바이트) — 화면에서 줄여 올리므로 보통 0.3~0.8MB */
export const WORK_PHOTO_MAX_BYTES = 8 * 1024 * 1024;

/** 사진 목록 한 줄(내용 빼고) — 이미지는 GET /work-photos/:id 로 따로 받는다 */
export interface WorkPhotoMeta {
  id: string;
  workOrderId: string;
  kind: WorkPhotoKind;
  caption: string | null;
  mediaType: string;
  size: number;
  width: number | null;
  height: number | null;
  uploadedBy: string;
  /** 내가 올린 사진인지 */
  mine: boolean;
  createdAt: string;
}

/**
 * 견적서 메타 — 견적 한 장에 필요한 머리 정보를 접수·계약·작업에서 모아 온 것.
 * 따로 저장하지 않고 조회할 때마다 원본에서 모은다(원본이 바뀌면 견적서도 따라가야 하므로).
 * 날짜는 모두 'YYYY-MM-DD'(한국 시간 기준) 문자열이다.
 */
export interface EstimateMeta {
  customerName: string | null;
  customerPhone: string | null;
  contractId: string | null; // 이미 계약됐으면 그 계약(견적 화면에서 바로 이동)
  contractNo: string | null;
  estimatorName: string | null;
  estimatorPhone: string | null;
  leadStatus: LeadStatus | null;
  productName: string | null;
  orgUnitName: string | null;
  receivedDate: string | null; // 접수일
  consultDate: string | null; // 상담일(방문견적일)
  contractDate: string | null; // 계약일
  workDate: string | null; // 작업일(이사일)
  // 진행 — 견적서 보내기 → 고객 서명 → 계약금 입금 → 작업
  sentAt: string | null; // 고객에게 견적서를 보낸 시각
  signedAt: string | null; // 고객 전자서명 시각
  depositPaidAt: string | null; // 계약금 입금 확인 시각
  contractApprovedAt: string | null; // 본사 계약 승인 시각
  depositAccount: string | null; // 안내한 계약금 계좌
  workOrderId: string | null;
}

// EST: 부가세 처리 — 상품/거래처에 따라 견적서에 포함으로 적기도 하고 별도로 적기도 한다.
export const VAT_MODES = ['EXCLUDED', 'INCLUDED'] as const;
export type VatMode = (typeof VAT_MODES)[number];

// MM-01: 재고 수불 유형 (입고/출고/조정)
export const STOCK_MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUST'] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

// CAT-01: 리빙·케어 서비스 주문 상태 (요청→일정확정→완료 / 취소)
export const SERVICE_ORDER_STATUS = ['REQUESTED', 'SCHEDULED', 'DONE', 'CANCELED'] as const;
export type ServiceOrderStatus = (typeof SERVICE_ORDER_STATUS)[number];

// AS-01: CS·AS 접수 유형/상태 (상담·불만=CS, 하자보수=AS)
export const SUPPORT_KINDS = ['CS', 'AS'] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];
export const SUPPORT_TICKET_STATUS = [
  'RECEIVED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'CANCELED',
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUS)[number];

// MM-02: 가맹점 발주 상태 (요청→승인→출고; 출고 전 취소 가능)
export const MATERIAL_ORDER_STATUS = ['REQUESTED', 'APPROVED', 'SHIPPED', 'CANCELED'] as const;
export type MaterialOrderStatus = (typeof MATERIAL_ORDER_STATUS)[number];

// MKT-01: 마케팅 캠페인 채널/상태
export const CAMPAIGN_CHANNELS = ['SMS', 'ALIMTALK'] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];
export const CAMPAIGN_CHANNEL_LABEL: Record<CampaignChannel, string> = {
  SMS: '문자(SMS·LMS)',
  ALIMTALK: '카카오 알림톡',
};
export const CAMPAIGN_STATUS = ['DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELED'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUS)[number];
export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: '작성 중',
  SCHEDULED: '예약됨',
  SENDING: '발송 중',
  SENT: '발송 완료',
  CANCELED: '취소',
};

/** 캠페인 받을 고객 고르기 조건 — 화면·서버 공용 */
export interface CampaignAudienceFilter {
  keyword?: string; // 이름·전화번호 일부
  sido?: string[]; // 시·도(고객 주소 또는 접수 출발·도착지)
  addressKeyword?: string; // 주소 일부(구·동·아파트명 …)
  moveDateFrom?: string; // 이사일(접수) 범위 YYYY-MM-DD
  moveDateTo?: string;
  receivedFrom?: string; // 접수일 범위
  receivedTo?: string;
  leadStatuses?: string[]; // 접수 진행상태(하나라도 해당하는 접수가 있는 고객)
  grades?: string[]; // 고객 등급
  orgUnitId?: string; // 담당 지점
  excludeRecentDays?: number; // 최근 N일 안에 캠페인을 받은 고객 제외
}

/** 문자 바이트 길이(EUC-KR 기준: 한글 2바이트) — 90바이트 넘으면 장문(LMS) */
export function smsBytes(text: string): number {
  let n = 0;
  for (const ch of text) n += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  return n;
}
export const SMS_MAX_BYTES = 90;

// ── HR-01: 인센티브/패널티 정책 엔진 (설정 기반 — 규칙=데이터) ──
export const HR_POLICY_KINDS = ['INCENTIVE', 'PENALTY'] as const; // 수당(+) / 패널티(−)
export type HrPolicyKind = (typeof HR_POLICY_KINDS)[number];

export const HR_TARGET_TYPES = ['EMPLOYEE', 'BRANCH'] as const; // 견적사원 / 지점
export type HrTargetType = (typeof HR_TARGET_TYPES)[number];

// 실적 지표. 금액형(매출)·건수형으로 나뉨. *_BRANCH_ONLY 는 지점 귀속만 가능.
export const HR_METRICS = [
  'CONTRACT_REVENUE', // 계약(서명) 매출
  'CONTRACT_COUNT', // 계약 건수
  'PAID_REVENUE', // 입금완료 매출
  'DONE_COUNT', // 완료 작업 수 (지점만)
  'AS_COUNT', // AS/하자 접수 수 (지점만)
] as const;
export type HrMetric = (typeof HR_METRICS)[number];
export const HR_METRICS_BRANCH_ONLY: HrMetric[] = ['DONE_COUNT', 'AS_COUNT'];
export const HR_METRICS_AMOUNT: HrMetric[] = ['CONTRACT_REVENUE', 'PAID_REVENUE'];

// 계산 방식: 정률(기준액×rate) | 단위당 정액(건수×amount)
export const HR_CALC_TYPES = ['RATE', 'FIXED_PER_UNIT'] as const;
export type HrCalcType = (typeof HR_CALC_TYPES)[number];

// 정산 결과(연월×대상유형): 대상별 라인 + 수당/패널티/순지급
export interface HrPayoutLine {
  policyId: string;
  policyName: string;
  kind: HrPolicyKind;
  metric: HrMetric;
  base: number; // 지표 실적값(매출 또는 건수)
  value: number; // 규칙 값(rate 또는 단위당 정액)
  amount: number; // 산출액(패널티는 음수)
}
export interface HrPayoutTarget {
  targetId: string;
  targetName: string;
  lines: HrPayoutLine[];
  incentive: number;
  penalty: number;
  net: number; // 수당 − 패널티
}
export interface HrPayoutResult {
  year: number;
  month: number;
  targetType: HrTargetType;
  targets: HrPayoutTarget[];
}

// EST-03: 견적 재료비 라인 상태 (DRAFT→재고 차감→DEDUCTED)
export const ESTIMATE_COST_LINE_STATUS = ['DRAFT', 'DEDUCTED', 'CANCELED'] as const;
export type EstimateCostLineStatus = (typeof ESTIMATE_COST_LINE_STATUS)[number];

// EST-04: 기업이전(B2B) 원가 적상식 문서 3종 (설계노트 F-2)
export const B2B_DOCUMENT_KINDS = ['quote', 'items', 'cost'] as const;
export type B2bDocumentKind = (typeof B2B_DOCUMENT_KINDS)[number]; // 견적서/물품내역서/산출내역서

// EST-04: 원가 적상식 산출 결과 (F-3)
export interface B2bCostBreakdown {
  materialCost: number; // 1.재료비(costLines 합)
  vehicleCost: number; // 2.차량비
  laborCost: number; // 3.노무비
  etcCost: number; // 4.기타
  subtotal: number; // 5.합계(1+2+3+4)
  overheadRate: number;
  overhead: number; // 6.공과잡비
  adminRate: number;
  admin: number; // 7.일반관리비
  profitRate: number;
  profit: number; // 8.이윤
  totalServiceCost: number; // 9.총 용역원가
  quotedAmount: number; // 10.견적가
}

// 기업이전 견적(옛 전자계약시스템 틀) — 산출내역서 한 장의 계산
// 5.합계 = 재료비+차량비+노무비+기타, 6.공과잡비 = 합계×율, 7.일반관리비 = (합계+공과잡비)×율,
// 8.이윤 = (합계+공과잡비+일반관리비)×율, 9.총 용역원가 = 합계+6+7+8, 10.견적가 = 총 용역원가를 만 원 단위로 내림(직접 적으면 그 값)
export const B2B_COST_SECTIONS = ['MATERIAL', 'VEHICLE', 'LABOR', 'ETC'] as const;
export type B2bCostSection = (typeof B2B_COST_SECTIONS)[number];
/** 장마다 섹션별로 깔아 두는 줄 수(옛 화면과 같게) */
export const B2B_SECTION_ROWS: Record<B2bCostSection, number> = {
  MATERIAL: 10,
  VEHICLE: 5,
  LABOR: 5,
  ETC: 5,
};

export interface B2bSheetTotals {
  sections: Record<B2bCostSection, number>;
  subtotal: number;
  overhead: number;
  admin: number;
  profit: number;
  totalServiceCost: number;
  quoted: number;
}

export function b2bSheetTotals(sheet: {
  rows: { section: string; qty: number | string; unitPrice: number | string }[];
  overheadRate: number | string;
  adminRate: number | string;
  profitRate: number | string;
  quotedOverride?: number | string | null;
}): B2bSheetTotals {
  const sections: Record<B2bCostSection, number> = { MATERIAL: 0, VEHICLE: 0, LABOR: 0, ETC: 0 };
  for (const r of sheet.rows) {
    if (r.section in sections)
      sections[r.section as B2bCostSection] += Math.round(
        Number(r.qty || 0) * Number(r.unitPrice || 0),
      );
  }
  const subtotal = sections.MATERIAL + sections.VEHICLE + sections.LABOR + sections.ETC;
  const overhead = Math.round(subtotal * Number(sheet.overheadRate || 0));
  const admin = Math.round((subtotal + overhead) * Number(sheet.adminRate || 0));
  const profit = Math.round((subtotal + overhead + admin) * Number(sheet.profitRate || 0));
  const totalServiceCost = subtotal + overhead + admin + profit;
  const override = sheet.quotedOverride;
  const quoted =
    override !== null && override !== undefined && override !== ''
      ? Math.round(Number(override))
      : Math.floor(totalServiceCost / 10000) * 10000;
  return { sections, subtotal, overhead, admin, profit, totalServiceCost, quoted };
}

export interface HealthResponse {
  status: 'ok';
  service: string;
  timestamp: string;
  /** 시연 서버인지 — 로그인 화면이 데모 계정 목록을 이때만 보여 준다(실운영 DEMO_SEED=off면 false) */
  demo: boolean;
}

// ── CRM-01: 대시보드 통계 (전환율 퍼널 + KPI + 가맹점별 매출) ──
export interface StatsOverview {
  funnel: { status: LeadStatus; count: number }[]; // 접수→완료 단계별 리드 수
  kpi: {
    leadTotal: number;
    contractCount: number; // SIGNED 계약 수
    doneCount: number; // 완료 작업 수
    revenue: number; // SIGNED 계약 총액
    collected: number; // PAID 입금액
    outstanding: number; // 미수금(revenue − collected)
    conversionRate: number; // 계약수 / 리드수 (0~1)
  };
  /** 지점별 실적 — 접수·계약(SIGNED)·작업(전체)·매출(SIGNED 총액) */
  byBranch: StatsByUnit[];
  /** 시·도별 실적 — 접수 출발지 기준(지도 모드) */
  byRegion: (Omit<StatsByUnit, 'orgUnitName' | 'orgUnitId' | 'lat' | 'lng'> & { sido: string })[];
}
export interface StatsByUnit {
  orgUnitName: string;
  /** 지점 위치(지도의 점). 좌표가 없으면 시·도 중심에 찍는다 */
  orgUnitId?: string | null;
  sido?: string | null;
  lat?: number | null;
  lng?: number | null;
  leadCount: number;
  contractCount: number;
  workCount: number;
  revenue: number;
}
// ── CRM-01b: 이상 지점 탐지 — 견적은 냈는데 전산상 미계약으로 남겨 수수료를 피하는 패턴 ──
export const ANOMALY_LEVELS = ['NORMAL', 'WATCH', 'SUSPECT'] as const;
export type AnomalyLevel = (typeof ANOMALY_LEVELS)[number];
export const ANOMALY_LEVEL_LABEL: Record<AnomalyLevel, string> = {
  NORMAL: '정상',
  WATCH: '주의',
  SUSPECT: '의심',
};
export interface BranchAnomalyMetrics {
  leadCount: number; // 기간 내 접수(취소 포함)
  quotedCount: number; // 견적까지 간 접수
  contractCount: number; // SIGNED 계약이 있는 접수
  /** 견적→계약 전환율(0~1) */
  conversionRate: number;
  /** 14일 넘게 견적토스·견적완료 등 계약 전 단계에 멈춘 접수 */
  stalledCount: number;
  stalledRate: number; // stalled / leadCount
  /** 이사일이 이미 지났는데 아직 계약 전 단계인 접수 — 가장 강한 신호 */
  pastMoveOpenCount: number;
  pastMoveOpenRate: number; // pastMoveOpen / leadCount
  quotedAmount: number; // 견적 금액 합(접수별 최신 견적)
  revenue: number; // SIGNED 계약 총액
  revenuePerLead: number;
  /** 이사일이 지난 미계약 건의 견적 합 — 전산 밖에서 계약됐을 가능성이 큰 매출(상한 추정) */
  missingRevenue: number;
  commissionRate: number; // 적용한 수수료율(0~1)
  /** 누락 추정 매출 × 수수료율 */
  commissionAtRisk: number;
}
export interface BranchAnomalyEvidence {
  leadNo: string;
  status: LeadStatus;
  customerName: string | null;
  moveDate: string | null;
  estimateAmount: number;
}
export interface BranchAnomaly {
  orgUnitId: string;
  orgUnitName: string;
  sido: string | null;
  score: number; // 0~100
  level: AnomalyLevel;
  reasons: string[];
  metrics: BranchAnomalyMetrics;
  evidence: BranchAnomalyEvidence[];
}
export interface BranchAnomalyReport {
  from: string;
  to: string;
  minLeads: number;
  /** 비교 기준(분석 대상 지점들의 중앙값) */
  baseline: {
    branchCount: number;
    conversionRate: number;
    stalledRate: number;
    pastMoveOpenRate: number;
    revenuePerLead: number;
  };
  /** PEERS=범위 안 지점 중앙값, DEFAULT=비교 지점이 3곳 미만이라 본사 기준값(접수당 매출 비교 생략) */
  baselineSource: 'PEERS' | 'DEFAULT';
  /** 접수가 minLeads 미만이라 오탐을 피하려고 뺀 지점 수 */
  excludedSmallBranches: number;
  commissionNote: string;
  method: string;
  branches: BranchAnomaly[];
}

export const STATS_METRICS = ['leadCount', 'contractCount', 'workCount', 'revenue'] as const;
export type StatsMetric = (typeof STATS_METRICS)[number];
export const STATS_METRIC_LABEL: Record<StatsMetric, string> = {
  leadCount: '접수 건수',
  contractCount: '계약 건수',
  workCount: '작업 건수',
  revenue: '매출',
};

// ── FND-03: 인증 + RBAC ──

// 주체 유형 (설계노트 1-B: 에이전트/워크플로우도 1급 주체)
export const PRINCIPAL_TYPES = ['HUMAN', 'AGENT', 'WORKFLOW'] as const;
export type PrincipalType = (typeof PRINCIPAL_TYPES)[number];

// 데이터 범위 (역할 부여 시 조직 스코프와 함께)
export const DATA_SCOPES = ['OWN', 'ORG', 'ALL'] as const;
export type DataScope = (typeof DATA_SCOPES)[number];

// 권한 = 데이터(코드 하드코딩 금지, 개발원칙 §5). 기능 단위 코드: <기능>.<액션>.
// 액션은 조회·등록·수정·삭제(CRUD) 네 가지 + 기능별 특수 권한(문자 발송 등).
// '*' = 전체 권한(슈퍼관리자). 새 기능은 PERMISSION_CATALOG에 한 줄 추가하면
// 권한 그룹 화면·시드에 자동으로 나타난다.
export const CRUD_ACTIONS = ['READ', 'CREATE', 'UPDATE', 'DELETE'] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];
export const CRUD_ACTION_LABEL: Record<CrudAction, string> = {
  READ: '조회',
  CREATE: '등록',
  UPDATE: '수정',
  DELETE: '삭제',
};

export interface PermissionResource {
  /** 권한 코드 앞부분(예: LEAD → LEAD.READ) */
  key: string;
  /** 권한 그룹 화면에 보이는 메뉴·기능 이름 */
  label: string;
  /** 메뉴 묶음(운영·관리·정산·시스템) */
  group: string;
  /** 이 기능에 쓰는 CRUD 액션 — 조회만 있는 기능도 있다 */
  actions: readonly CrudAction[];
  /** CRUD로 표현되지 않는 행동 */
  specials?: readonly { action: string; label: string }[];
  /** 화면에 덧붙일 설명 */
  hint?: string;
}

const ALL_CRUD = CRUD_ACTIONS;
export const PERMISSION_CATALOG: readonly PermissionResource[] = [
  // 운영
  { key: 'STATS', label: '대시보드·통계', group: '운영', actions: ['READ'] },
  {
    key: 'AI',
    label: 'AI 비서',
    group: '운영',
    actions: [],
    specials: [
      { action: 'USE', label: 'AI 비서 사용' },
      { action: 'MANAGE', label: '에이전트 빌더' },
      { action: 'ADMIN', label: 'AI 관리(모델·사용자별 권한·사용량)' },
      { action: 'DEV', label: '개발자 메뉴 — AI 도구 목록·시험 실행' },
    ],
    hint: 'AI는 사용자 본인 권한 안에서만 도구를 실행합니다',
  },
  {
    key: 'CS_CALL',
    label: '콜센터 접수',
    group: '운영',
    actions: [],
    specials: [
      { action: 'ALL', label: '상담 관리 — 모든 상담·문자 보기, 상담 메모 프리셋 관리' },
      { action: 'EXTENSIONS', label: '내선 관리 — 돌려주기 내선 등록·수정' },
      { action: 'SETTING', label: '상담 설정 — 전화 받는 시간(사람·AI), AI 전화 문구, 안내 멘트' },
    ],
    hint: "내 상담·내가 보낸 문자는 권한 없이 봅니다. 이 권한은 상담 콜 목록·문자 내역에서 '전체'를 열고, 상담 메모 프리셋을 고칩니다",
  },
  {
    key: 'LEAD',
    label: '접수',
    group: '운영',
    actions: ALL_CRUD,
    specials: [
      { action: 'CLOSURE', label: '이사일 마감 걸기·풀기(지점은 자기 지점만)' },
      { action: 'CANCEL', label: '접수 취소' },
      { action: 'SOURCE', label: '접수경로 수정' },
      { action: 'TOSS', label: '지점에 넘기기 — 본사 접수·반려 건을 가맹점에 배정' },
      { action: 'TOSS_GRANT', label: '토스 권한 주기 — 누가 지점에 넘길 수 있는지 정함(대표)' },
      {
        action: 'ASSIGN_RULE',
        label: '배정 관리 — 자동·수동 배정 시간, 순서, 반려 가능 시간 정하기(대표)',
      },
    ],
  },
  { key: 'ESTIMATE', label: '견적', group: '운영', actions: ALL_CRUD },
  {
    key: 'CONTRACT',
    label: '계약',
    group: '운영',
    actions: ALL_CRUD,
    specials: [{ action: 'APPROVE', label: '계약 승인(본사)' }],
    hint: '계약 승인 = 서명·계약금이 들어온 계약미승인 건을 본사가 확인하고 계약으로 올립니다',
  },
  { key: 'PAYMENT', label: '입금', group: '운영', actions: ALL_CRUD },
  { key: 'WORK_ORDER', label: '작업', group: '운영', actions: ALL_CRUD },
  { key: 'SERVICE_ORDER', label: '리빙·케어', group: '운영', actions: ALL_CRUD },
  {
    key: 'SUPPORT',
    label: '고객지원',
    group: '운영',
    actions: ALL_CRUD,
    specials: [{ action: 'MANAGE', label: 'A/S 접수 유형 설정' }],
  },
  { key: 'MARKETING', label: '캠페인', group: '운영', actions: ALL_CRUD },
  {
    key: 'NOTIFICATION',
    label: '문자·알림톡',
    group: '운영',
    actions: ['READ'],
    specials: [{ action: 'SEND', label: '고객에게 직접 발송' }],
  },
  { key: 'CALENDAR', label: '일정', group: '운영', actions: ALL_CRUD },
  // 공통 — 팀 구분 없이 쓰는 업무 도구
  {
    key: 'NOTICE',
    label: '공지사항',
    group: '공통',
    actions: ALL_CRUD,
    hint: '조회 = 모든 공지 열람. 전사·내 소속 조직 공지는 권한 없이 볼 수 있습니다',
  },
  {
    key: 'TASK',
    label: '작업관리',
    group: '공통',
    actions: ALL_CRUD,
    hint: '조회 = 데이터 범위 안 작업관리 열람. 내가 담당·요청한 업무는 권한 없이 보고 상태를 바꿀 수 있습니다',
  },
  // 관리
  { key: 'CUSTOMER', label: '고객', group: '관리', actions: ALL_CRUD },
  { key: 'PRODUCT', label: '상품', group: '관리', actions: ALL_CRUD },
  { key: 'CBM_ITEM', label: '이사물품·방 템플릿', group: '관리', actions: ALL_CRUD },
  { key: 'ADDON', label: '부가서비스', group: '관리', actions: ALL_CRUD },
  { key: 'PRICE_CONDITION', label: '가격조건', group: '관리', actions: ALL_CRUD },
  { key: 'PARTNER', label: '거래처', group: '관리', actions: ALL_CRUD },
  { key: 'ORG_UNIT', label: '조직·지점', group: '관리', actions: ALL_CRUD },
  { key: 'EMPLOYEE', label: '직원', group: '관리', actions: ALL_CRUD },
  { key: 'COMMON_CODE', label: '공통코드·설정', group: '관리', actions: ALL_CRUD },
  { key: 'ASSET', label: '계약·자산', group: '관리', actions: ALL_CRUD },
  {
    key: 'BRANCH_CASE',
    label: '지점 관리 기록',
    group: '관리',
    actions: ALL_CRUD,
    hint: '데이터 범위가 소속 조직이면 그 지점(+하위) 기록만 보입니다',
  },
  // 인사 — 본인 일(휴가 신청·출퇴근·내 결재함·결재 처리)은 권한 없이 로그인만으로. 여기 권한은 관리용
  {
    key: 'APPROVAL',
    label: '전자결재',
    group: '인사',
    actions: ['READ'],
    specials: [{ action: 'MANAGE', label: '결재선 설정' }],
    hint: '조회 = 모든 결재 문서 열람. 내 문서·내 결재 차례는 권한 없이 볼 수 있습니다',
  },
  {
    key: 'LEAVE',
    label: '휴가',
    group: '인사',
    actions: ['READ', 'UPDATE'],
    hint: '조회 = 전 직원 연차 현황, 수정 = 연차 조정·휴가 종류. 내 휴가 신청은 권한 없이 됩니다',
  },
  {
    key: 'ATTENDANCE',
    label: '근태',
    group: '인사',
    actions: ['READ', 'UPDATE'],
    specials: [{ action: 'IMPORT', label: '근태 엑셀 업로드' }],
    hint: '조회 = 전 직원 근태, 수정 = 기록 고치기·근무시간 설정. 출퇴근·내 근태·정정 신청은 권한 없이 됩니다',
  },
  // 정산
  {
    key: 'SETTLEMENT',
    label: '정산',
    group: '정산',
    actions: ALL_CRUD,
    specials: [
      {
        action: 'SETTING',
        label: '수수료 설정 — 토스수수료·이사수수료 구간표 정하기(대표)',
      },
    ],
  },
  { key: 'BILLING', label: '청구', group: '정산', actions: ALL_CRUD },
  {
    key: 'HR',
    label: '인사·평가',
    group: '정산',
    actions: ALL_CRUD,
    hint: '성과 평가: 조회 = 조직·직원 지표·점수 보기, 수정 = 지표 구성·목표·실적 입력',
  },
  { key: 'MATERIAL', label: '자재', group: '정산', actions: ALL_CRUD },
  { key: 'MATERIAL_ORDER', label: '자재 발주', group: '정산', actions: ALL_CRUD },
  // 시스템
  { key: 'USER', label: '계정', group: '시스템', actions: ALL_CRUD },
  {
    key: 'ROLE',
    label: '권한 그룹·직책',
    group: '시스템',
    actions: ALL_CRUD,
    hint: '자기가 가진 권한까지만 다른 그룹에 줄 수 있습니다',
  },
  {
    key: 'DASHBOARD',
    label: '대시보드 관리',
    group: '시스템',
    actions: ALL_CRUD,
    hint: '대시보드 템플릿을 만들고 권한 그룹·사용자에게 기본으로 지정합니다',
  },
  {
    key: 'MENU',
    label: '메뉴 관리',
    group: '시스템',
    actions: ALL_CRUD,
    hint: '팀(소속)·권한 그룹·직책별 사이드바 메뉴 구성을 정합니다. 내 메뉴 순서 바꾸기는 권한 없이 됩니다',
  },
  { key: 'AUDIT', label: '변경 이력', group: '시스템', actions: ['READ'] },
  {
    key: 'FRANCHISE',
    label: '가맹',
    group: '관리',
    actions: ALL_CRUD,
    hint: '가맹점 현황(계약·가맹비·보증금·재계약)과 가맹 영업 CRM(가맹점 모집 상담)',
  },
  {
    key: 'B2B_CRM',
    label: '기업영업 CRM',
    group: '운영',
    actions: ALL_CRUD,
    hint: '기업 이전 영업 — 리드·현장 실사·견적·수주 단계와 상담 기록',
  },
  {
    key: 'KNOWLEDGE',
    label: '지식베이스',
    group: '공통',
    actions: ['CREATE', 'UPDATE', 'DELETE'],
    hint: '지식베이스 보기는 권한 없이 됩니다. 이 권한은 회사 문서·지침을 올리고 고칩니다',
  },
  {
    key: 'DUTY',
    label: '업무분장',
    group: '공통',
    actions: [],
    specials: [{ action: 'MANAGE', label: '조직 역할·업무분장 정하기' }],
    hint: '업무분장 보기는 권한 없이 됩니다. 이 권한은 조직의 역할과 업무 항목·담당자를 정합니다',
  },
  {
    key: 'SPACE',
    label: '공간 예약',
    group: '시스템',
    actions: [],
    specials: [{ action: 'MANAGE', label: '공간 관리·모든 예약 수정·대여 고객 정보' }],
    hint: '예약하기·내 예약 고치기는 권한 없이 됩니다. 이 권한은 공간을 만들고 고치며, 남의 예약과 외부 대여 고객 정보(연락처·대여료)를 다룹니다',
  },
  {
    key: 'DRIVE',
    label: '드라이브',
    group: '시스템',
    actions: [],
    specials: [{ action: 'MANAGE', label: '모든 조직·공유 드라이브 관리' }],
    hint: '내 드라이브와 내 조직·공유 드라이브는 권한 없이 씁니다. 이 권한은 모든 조직·공유 드라이브를 관리자로 엽니다(개인 드라이브는 제외)',
  },
  {
    key: 'SYSTEM_LOG',
    label: '시스템 로그',
    group: '시스템',
    actions: ['READ'],
    hint: '서버·화면에서 난 오류와 경고를 봅니다(디버깅용)',
  },
  {
    key: 'DATA_ACCESS',
    label: '오래된 데이터 열람',
    group: '시스템',
    actions: [],
    specials: [
      {
        action: 'APPROVE',
        label: '1년 지난 데이터 열람·내려받기 요청 승인(대표) — 본인은 승인 없이 열람',
      },
    ],
    hint: '고객 데이터 유출을 막으려고, 1년 지난 데이터는 대표 승인을 받아야 보거나 내려받을 수 있습니다',
  },
];

/** 카탈로그에서 펼친 전체 권한 코드 */
export const PERMISSIONS: string[] = PERMISSION_CATALOG.flatMap((r) => [
  ...r.actions.map((a) => `${r.key}.${a}`),
  ...(r.specials ?? []).map((s) => `${r.key}.${s.action}`),
]);
export type Permission = string;

/** 권한 코드 → 사람이 읽는 이름(예: LEAD.UPDATE → 접수 · 수정) */
export function permissionLabel(code: string): string {
  if (code === '*') return '전체 권한';
  const [key, action] = code.split('.');
  const r = PERMISSION_CATALOG.find((x) => x.key === key);
  if (!r) return code;
  const special = r.specials?.find((s) => s.action === action);
  const label = special?.label ?? CRUD_ACTION_LABEL[action as CrudAction] ?? action;
  return `${r.label} · ${label}`;
}
export const PERMISSION_WILDCARD = '*';
/** 상담 콘솔 — 모든 상담원의 상담·문자 내역 보기 */
export const PERM_CS_ALL = 'CS_CALL.ALL';
/** 이사일 마감 걸기·풀기 — 본부장·지점장 */
export const PERM_CLOSURE = 'LEAD.CLOSURE';
/** 접수 취소(중복 접수 대체 포함) — 고객관리부 */
export const PERM_LEAD_CANCEL = 'LEAD.CANCEL';
/** 등록된 접수의 접수경로 수정 — 고객관리부 */
export const PERM_LEAD_SOURCE = 'LEAD.SOURCE';
/** 본사 접수를 지점(가맹점)에 넘기기 */
export const PERM_TOSS = 'LEAD.TOSS';
/** 토스 권한(누가 LEAD.TOSS를 갖는지) 정하기 — 대표 */
export const PERM_TOSS_GRANT = 'LEAD.TOSS_GRANT';
/** 1년 지난 데이터 열람 요청 승인 — 대표(본인은 승인 없이 열람) */
export const PERM_DATA_APPROVE = 'DATA_ACCESS.APPROVE';
/** 토스 권한 그룹 — 대표가 사람을 넣고 뺀다 */
export const ROLE_TOSS = 'TOSS_MANAGER';

// 기본 역할 코드 (시드)
export const ROLE_SUPER_ADMIN = 'SUPER_ADMIN';
// 외부 전속업체 제한 역할 (OPS-04): 본인 소속 partner의 작업오더만 조회
export const ROLE_OUTSOURCE = 'OUTSOURCE';
// 가맹점 역할 (APP-02): 본인 소속 조직(+하위)의 리드·견적·계약·작업·발주만 조회/발주
export const ROLE_FRANCHISE = 'FRANCHISE';
// 현장 작업팀 역할 (APP-03): 본인에게 배정된 작업만 조회 + 시작·완료. 로그인 시 현장 화면으로 진입
export const ROLE_FIELD = 'FIELD';

/** 이 역할들은 로그인 시 관리자 ERP가 아니라 현장 화면(/field)으로 들어간다. */
export const FIELD_ROLES: string[] = [ROLE_FIELD, ROLE_OUTSOURCE];

/** 어디서 로그인하는지 — APP: 휴대폰 앱(통인현장앱), WEB: 브라우저, DESKTOP: 데스크톱 앱 */
export const LOGIN_CLIENTS = ['APP', 'WEB', 'DESKTOP'] as const;
export type LoginClient = (typeof LOGIN_CLIENTS)[number];

export interface LoginRequest {
  loginId: string;
  password: string;
  client?: LoginClient;
  /** 문자로 확인해 둔 휴대폰이면 — 다시 묻지 않는다 */
  deviceId?: string;
  deviceSecret?: string;
}

/**
 * 로그인 보안 단계(전체관리자가 정한다)
 * PASSWORD: 비밀번호만 / PHONE: 휴대폰 앱은 처음 한 번 문자 확인 / FULL: 웹·데스크톱도 휴대폰 앱 번호로 확인
 */
export const LOGIN_LEVELS = ['PASSWORD', 'PHONE', 'FULL'] as const;
export type LoginLevel = (typeof LOGIN_LEVELS)[number];

export interface LoginSecurity {
  level: LoginLevel;
  /** 단계와 상관없이 가장 높은 단계로 먼저 써 보는 아이디 */
  testLoginIds: string[];
  /** 켜져 있는 계정 수 */
  active: number;
  /** 휴대폰 앱을 확인해 둔 사람 수 */
  ready: number;
  /** 문자를 받을 휴대폰 번호가 없는 계정 */
  noPhone: { id: string; loginId: string; name: string | null }[];
}

/** 비밀번호는 맞았고 인증번호를 넣을 차례 */
export interface LoginVerifyStep {
  challengeId: string;
  /** SMS: 휴대폰 문자로 받은 번호, APP: 휴대폰 앱이 보여 주는 번호 */
  kind: 'SMS' | 'APP';
  /** 문자를 보낸 번호(가운데 가림). null이면 등록된 휴대폰 번호가 없다 */
  phone?: string | null;
  /** 문자를 다시 받을 수 있을 때까지 남은 초 */
  wait?: number;
  /** 확인해 둔 휴대폰이 있는지 — 없으면 휴대폰 앱에 먼저 로그인해야 한다 */
  appReady?: boolean;
  /** 휴대폰 앱으로 알림을 보냈는지 */
  pushed?: boolean;
}

/** accessToken(로그인됨) 아니면 verify(인증번호 차례) */
export interface LoginResponse {
  accessToken?: string;
  tokenType?: 'Bearer';
  expiresIn?: number; // 초
  verify?: LoginVerifyStep;
  /** 방금 확인한 휴대폰 — 기기에 보관해 두고 다음 로그인 때 보낸다 */
  device?: { id: string; secret: string };
}

// 현재 주체(사람/에이전트 공용) — /auth/me 응답 & request.user
export interface AuthPrincipal {
  userId: string;
  loginId: string;
  principalType: PrincipalType;
  employeeId: string | null; // 직원 계정이면 연결된 직원(현장 배정 조회에 사용). 외부인·에이전트는 null
  employeeName: string | null; // 연결된 직원 이름(담당자 기본값 표시용). employeeId가 null이면 null
  employeeOrgUnitId: string | null; // 연결된 직원의 소속 조직(접수 지점 기본값)
  /** 겸직(추가 소속) 조직 — 메뉴·공지·작업관리는 주 소속과 함께 따른다. 결재선·데이터 범위는 주 소속·권한 기준 */
  concurrentOrgUnitIds?: string[];
  partnerId: string | null; // 외부 전속/제휴 소속(있으면 partner 범위로 제한, OPS-04)
  permissions: string[]; // 평탄화된 permission code (또는 '*')
  scopes: {
    roleCode: string;
    dataScope: DataScope;
    orgScopeId: string | null;
    /** 이 권한 그룹은 로그인하면 현장앱(/field)으로 들어간다 */
    fieldApp?: boolean;
  }[];
  /** 직책·직급(표시용 — 권한과는 별개) */
  positionName?: string | null;
  /** 임시 비밀번호로 들어온 상태 — 화면이 비밀번호 바꾸기를 먼저 묻는다(다음으로 넘길 수 있다) */
  mustChangePassword?: boolean;
  /** 아직 자기 정보(연락처 등)를 확인하지 않은 직원 — 로그인 뒤 '내 정보 입력'을 먼저 보여 준다 */
  needsProfile?: boolean;
  /** 지금 로그인(세션) — 로그아웃·다른 기기 끊기에 쓴다 */
  sessionId?: string;
  /** 확인된 휴대폰 앱 — 웹·데스크톱 로그인 번호를 내줄 수 있다 */
  loginCode?: boolean;
}

// ── SET-01: 입금/미수금 관리 (레거시 입금-고객입금관리/고객별미수금/월별금액 대체) ──

// 고객별 미수금: 청구(SIGNED 계약 총액) − 입금(PAID) = 미수금
export interface CustomerReceivable {
  customerId: string;
  /** 고객 번호(화면에 보이는 ID) */
  customerNo: string | null;
  customerName: string;
  phone: string | null;
  /** 이 고객의 서명 계약 — 최근 것부터(계약서로 바로 가기) */
  contracts: { id: string; contractNo: string }[];
  /** 담당자 — 최근 계약의 접수 담당(없으면 견적 담당) */
  owner: { id: string; name: string } | null;
  contractCount: number;
  billed: number; // 청구액(SIGNED 계약 totalAmount 합)
  paid: number; // 입금액(PAID payment 합)
  outstanding: number; // 미수금 = billed − paid
}

// 월별 입금액 (PAID payment의 paidAt 기준)
export interface MonthlyInflow {
  month: string; // YYYY-MM
  count: number;
  total: number;
}

// ── SET-02: 지점 정산/수수료 ──

// 수수료 산정 방식: 정률(기준액×rate) | 정액(건당 고정)
export const COMMISSION_CALC_TYPES = ['RATE', 'FIXED'] as const;
export type CommissionCalcType = (typeof COMMISSION_CALC_TYPES)[number];

// 지점 정산 결과(특정 지점·연월): 계약별 수수료 + 합계
export interface BranchSettlementLine {
  contractId: string;
  contractNo: string;
  customerName: string;
  serviceLine: string | null;
  source: string | null;
  base: number; // 정산 기준액(SIGNED 계약 총액)
  ruleId: string | null; // 적용 규칙(없으면 0원)
  ruleName: string | null;
  calcType: CommissionCalcType | null;
  commission: number;
}

export interface BranchSettlement {
  orgUnitId: string;
  orgUnitName: string;
  year: number;
  month: number;
  contractCount: number;
  baseTotal: number;
  commissionTotal: number;
  lines: BranchSettlementLine[];
}

// ── SET-03: 전속/B2B 청구·수금 + 마진 (설계노트 D-3) ──

export const INVOICE_STATUS = ['DRAFT', 'ISSUED', 'COLLECTED', 'CANCELED'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUS)[number];

// 계약별 마진: 매출(계약 총액) − 전속원가(작업오더 billedCost)
export interface ContractMargin {
  contractId: string;
  contractNo: string;
  customerName: string;
  revenue: number; // 매출
  outsourceCost: number; // 전속원가(billedCost)
  margin: number; // 매출 − 전속원가
  /** 작업오더가 있으면 그 id — 전속 원가를 넣을 대상(없으면 아직 작업으로 안 넘어간 계약) */
  workOrderId?: string | null;
}

// 거래처별 미수금: 청구(ISSUED+COLLECTED) − 수금
export interface PartnerReceivable {
  partnerId: string;
  partnerName: string;
  invoiceCount: number;
  billed: number;
  collected: number;
  outstanding: number;
}

/** AI 에이전트 대화 — 한 번에 붙이는 파일 수·크기, 대화 제목 길이(화면·서버 같은 값) */
export const AI_ATTACHMENT_MAX_COUNT = 5;
export const AI_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const AI_TITLE_MAX = 60;

export * from './agent-blueprint';
export * from './drive';
export * from './dashboard';
export * from './widget-studio';
export * from './hr';
export * from './cs-setting';
export * from './assign-rule';
export * from './branch-statement';
export * from './performance';
export * from './territory';
export * from './phone';
export * from './franchise';
export * from './crm';
export * from './knowledge';
export * from './menu';
export * from './branch-account';
export * from './pii-text';

// ── 공통 업무: 공지사항 · 작업관리 · 계약·자산 · 지점 관리 기록 ──

/** 공지 대상 — 전사 또는 고른 조직(+하위 조직이 본다) */
export const NOTICE_AUDIENCE = ['ALL', 'ORG'] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCE)[number];

export const TASK_STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'HOLD'] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: '할 일',
  IN_PROGRESS: '진행 중',
  HOLD: '보류',
  DONE: '완료',
};
export const TASK_PRIORITY = ['A', 'B', 'C'] as const;
export type TaskPriority = (typeof TASK_PRIORITY)[number];

export const ASSET_KIND = ['PATENT', 'TRADEMARK', 'LEASE', 'INSURANCE', 'RENTAL', 'ETC'] as const;
export type AssetKind = (typeof ASSET_KIND)[number];
export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  PATENT: '특허',
  TRADEMARK: '상표권',
  LEASE: '임대차',
  INSURANCE: '보험',
  RENTAL: '리스·렌탈',
  ETC: '기타 계약',
};
/** 금액 기준 — 월·연 단위 또는 총액 */
export const ASSET_AMOUNT_UNIT = ['MONTH', 'YEAR', 'TOTAL'] as const;
export type AssetAmountUnit = (typeof ASSET_AMOUNT_UNIT)[number];
export const ASSET_AMOUNT_UNIT_LABEL: Record<AssetAmountUnit, string> = {
  MONTH: '월',
  YEAR: '연',
  TOTAL: '총액',
};

export const BRANCH_CASE_KIND = [
  'INSPECTION',
  'ILLEGAL',
  'INSURANCE',
  'LAWSUIT',
  'RENEWAL',
  'COMPLAINT',
] as const;
export type BranchCaseKind = (typeof BRANCH_CASE_KIND)[number];
export const BRANCH_CASE_KIND_LABEL: Record<BranchCaseKind, string> = {
  INSPECTION: '현장점검',
  ILLEGAL: '불법영업',
  INSURANCE: '보험처리',
  LAWSUIT: '소송',
  RENEWAL: '재계약',
  COMPLAINT: '민원',
};
export const BRANCH_CASE_STATUS = ['OPEN', 'IN_PROGRESS', 'CLOSED'] as const;
export type BranchCaseStatus = (typeof BRANCH_CASE_STATUS)[number];
export const BRANCH_CASE_STATUS_LABEL: Record<BranchCaseStatus, string> = {
  OPEN: '접수',
  IN_PROGRESS: '처리 중',
  CLOSED: '종결',
};
