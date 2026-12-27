import i18n from '../../i18n';
import type { EstimateMeta, EstimateOptionDef, MoveCatalog, VolumeUnit } from '@tongin/shared';

/** 거리 할증 기준 — 무료 거리(km)·넘는 1km마다 금액(원) */
export interface DistanceRule {
  freeKm: number;
  perKm: number;
}

/** GET /estimates/:id 응답(견적 상세 화면에서 쓰는 부분) */
export interface EstimateZone {
  id: string;
  name: string;
  roomKey: string | null;
  sortOrder: number;
}
export interface EstimateLine {
  id: string;
  zoneId: string | null;
  cbmItemId: string | null;
  itemName: string;
  itemNameEng: string | null;
  cbm: string | number;
  ton: string | number | null;
  qty: string | number;
  handling: string;
  memo: string | null;
}
export interface EstimateAddon {
  id: string;
  addonServiceId: string | null;
  isExtra: boolean;
  code: string | null;
  variant: string | null;
  serviceDate: string | null;
  name: string;
  amount: string | number;
  memo: string | null;
}
export interface EstimateDetailData {
  id: string;
  estimateNo: string;
  status: string;
  leadId: string;
  customerId: string;
  productId: string;
  serviceLine: string | null;
  /** 상품의 견적 입력 틀 — B2B면 기업이전 3단계(기본정보·물품정보·산출내역서) */
  estimateForm?: 'HOME' | 'B2B';
  totalCbm: string | number;
  totalTon: string | number;
  volumeUnit: VolumeUnit;
  /** 3단계를 한 번이라도 저장했나 — 아직이면 '기본선택' 상품을 미리 체크해 둔다 */
  optionsSavedAt: string | null;
  baseAmount: string | number | null;
  totalAmount: string | number | null;
  moveAmount: string | number | null;
  vatMode: string;
  vatAmount: string | number | null;
  depositAmount: string | number | null;
  balanceAmount: string | number | null;
  fromZipcode: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  fromSido: string | null;
  fromSigungu: string | null;
  fromLat: number | null;
  fromLng: number | null;
  toZipcode: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  toSido: string | null;
  toSigungu: string | null;
  toLat: number | null;
  toLng: number | null;
  /** 출발지 → 도착지 거리(km) — 주소가 바뀌면 서버가 다시 잰다 */
  distanceKm: string | number | null;
  durationMin: number | null;
  distanceSource: 'KAKAO' | 'STRAIGHT' | 'NONE' | null;
  distanceRule: DistanceRule;
  fromPyeong: number | null;
  toPyeong: number | null;
  fromAccess: string;
  fromAccessNote: string | null;
  toAccess: string;
  toAccessNote: string | null;
  /** 작업 지시사항 — 고객 계약서와 작업팀 화면에 나온다 */
  workInstructions: string | null;
  /** 직원만 보는 메모 */
  memo: string | null;
  zones: EstimateZone[];
  lines: EstimateLine[];
  addons: EstimateAddon[];
  /** 상품 카탈로그 + 이 견적 상품 구성에서의 역할(필수·기본선택·선택, 구성 밖은 null) */
  optionCatalog: EstimateOptionDef[];
  /** 2단계 물품정보 — 방 틀·이사물품·처리방법 */
  moveCatalog: MoveCatalog;
  lead: {
    id: string;
    leadNo: string;
    visitDate: string | null;
    moveDate: string | null;
    /** 고객 요청사항(상담 콘솔에서 받은 요청) */
    customerRequest: string | null;
    /** 상품 특이사항 — 접수 때 업체 혜택·메모를 옮겨 둔 것(고칠 수 있음) */
    productNote?: string | null;
    /** 접수의 담당 지점 */
    orgUnitId?: string;
    /** 지점 반려(마지막) — 형태·사유·일시·반려한 지점 */
    rejectKind?: string | null;
    rejectReason?: string | null;
    rejectedAt?: string | null;
    tossedAt?: string | null;
    tossedByEmp?: { id: string; name: string } | null;
    rejectedFromOrgId?: string | null;
    /** 접수 취소 형태·사유 */
    cancelKind?: string | null;
    /** 중복 접수 — 이 접수가 대체한 먼저 건 / 이 접수를 대체한 새 건 */
    dupOf?: { id: string; leadNo: string } | null;
    dupLeads?: { id: string; leadNo: string }[];
    cancelReason?: string | null;
    /** 제휴·전속 업체(제휴이사·전속이사) — 혜택을 견적 위에 띄운다 */
    partner: {
      id: string;
      name: string;
      type: string;
      benefit: string | null;
      intake: string | null;
    } | null;
  } | null;
  meta: EstimateMeta;
}

/** 탭 공통 props — 저장하면 서버가 돌려준 최신 상세로 화면 전체를 갱신한다 */
export interface TabProps {
  data: EstimateDetailData;
  canEdit: boolean;
  onSaved: (next: EstimateDetailData) => void;
  onDirtyChange: (dirty: boolean) => void;
  /** 지금 고칠 수 없는 이유(고객 서명 완료 등) — 저장 줄에 보여 준다 */
  lockedReason?: string;
  /** 고객 서명 뒤 — 금액 칸(옵션 고르기·옵션 금액·종류)만 잠그고 나머지는 고칠 수 있다 */
  priceLocked?: boolean;
}

export const won = (v: unknown) =>
  v == null || v === '' || Number.isNaN(Number(v))
    ? '-'
    : i18n.t('est.won', { v0: Number(v).toLocaleString() });

/** 숫자 입력 문자열 → 숫자(빈칸은 0). 콤마가 섞여 들어와도 받아 준다. */
export const toNum = (v: string) => {
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
