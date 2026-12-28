import type { B2bCostSection, B2bSheetTotals } from '@tongin/shared';

/** 서버(GET /estimates/:id/corp)가 주는 기업이전 견적 */
export interface CorpAddr {
  zipcode: string | null;
  addr: string | null;
  addrDetail: string | null;
}
export interface CorpBasic {
  clientCompany: string | null;
  clientContact: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  hqCompany: string | null;
  hqContact: string | null;
  hqPhone: string | null;
  hqEmail: string | null;
  title: string | null;
  employeeCount: number | null;
  workDate1: string | null;
  workDate2: string | null;
  quoteDate: string | null;
  conditions: string | null;
  addresses: { from: CorpAddr; to: CorpAddr }[];
  workDetail1: string | null;
  workDetail2: string | null;
}
export interface CorpItem {
  b2bItemId: string | null;
  category: string;
  name: string;
  unitCbm: number;
  qty: number;
  handling: string;
}
export interface CorpSpace {
  sheetNo: number;
  spaceCode: string | null;
  name: string;
  items: CorpItem[];
}
export interface CorpCostRow {
  section: B2bCostSection;
  name: string | null;
  spec: string | null;
  qty: number;
  unit: string | null;
  unitPrice: number;
  note: string | null;
}
export interface CorpSheet {
  itemName: string | null;
  workType: string | null;
  workContent: string | null;
  note: string | null;
  overheadRate: number;
  adminRate: number;
  profitRate: number;
  quotedOverride: number | null;
  rows: CorpCostRow[];
  totals: B2bSheetTotals;
}
export interface CorpData {
  saved: { basic: boolean; items: boolean; cost: boolean };
  basic: CorpBasic;
  spaces: CorpSpace[];
  sheets: CorpSheet[];
}

/** GET /estimates/corp/catalog */
export interface CorpCatalog {
  spaces: { code: string; name: string; nameEng: string | null }[];
  categories: string[];
  items: { id: string; category: string; name: string; unitCbm: number }[];
  presets: { section: B2bCostSection; name: string; spec: string | null; unit: string | null }[];
  handlings: { code: string; name: string }[];
  sectionRows: Record<B2bCostSection, number>;
}

export interface CorpTabProps {
  estimateId: string;
  data: CorpData;
  catalog: CorpCatalog;
  canEdit: boolean;
  /** 고객 서명 뒤 — 금액(산출내역서 수량·단가·비율·견적가)만 잠근다. 나머지는 고칠 수 있다 */
  priceLocked?: boolean;
  onSaved: (next: CorpData) => void;
  onDirtyChange: (dirty: boolean) => void;
}

let uidSeq = 0;
/** 이 기기에 보관했다 되살린 줄과 겹치지 않게 연 시각을 붙인다 */
const opened = Date.now().toString(36);
export const uid = () => `c${opened}-${++uidSeq}`;

/** 숫자 입력값(문자열) → 숫자 */
export const num = (v: string | number | null | undefined) => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
export const won = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const cbm = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
