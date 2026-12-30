import type { ReactNode } from 'react';
import type { MaskKind } from '../../lib/mask';

export type Row = Record<string, unknown>;

export interface Column {
  title: ReactNode;
  dataIndex?: string;
  numeric?: boolean;
  render?: (row: Row) => ReactNode;
  /** 고정 픽셀 너비. 미지정 시 테이블이 자동 배분. */
  width?: number;
  /** 최소 너비(px). flex와 함께 쓰면 유용. */
  minWidth?: number;
  /** 남는 가로 공간을 이 비율로 흡수(0/미지정 = 고정폭). */
  flex?: number;
  /**
   * 내보내기(CSV·Excel 등)에 쓸 값. 지정하지 않으면 render로 화면에 그린 글자를, render도 없으면
   * dataIndex 원본 값을 쓴다. 화면 글자를 뽑지 못하는 칸(라우터 링크 등)이나 숫자로 내보내고 싶은 칸에 쓴다.
   */
  exportValue?: (row: Row) => string | number | null;
  /**
   * 개인정보 가리기 종류. 지정하지 않으면 칸 제목으로 짐작한다(전화·연락처 → phone, 주소·출발지 → address,
   * 고객명·이름 → name). 짐작이 틀린 칸은 false로 끈다. 가리기는 표 툴바 '가리기'·내보내기 '가려서 받기'에서 고른다.
   */
  mask?: MaskKind | false;
  /**
   * 셀 안에 여러 줄을 정말로 쌓아야 할 때만(예: 줄 수가 정해지지 않은 산출 내역).
   * 켜면 이 표의 행이 내용 높이만큼 늘어난다(고정 높이에 잘리지 않게) — 단순히 다른 필드를
   * 둘째 줄에 붙이는 용도라면 컬럼을 하나 더 만드는 게 원칙(한 칸 = 한 줄 = 한 정보).
   */
  multiline?: boolean;
}

export interface FormField {
  name: string;
  label: string;
  required?: boolean;
  /** chips = 몇 개 안 되는 선택지를 칩으로 한 번에 보이기(상태 등) */
  type?:
    | 'text'
    | 'number'
    | 'select'
    | 'chips'
    | 'address'
    | 'date'
    | 'tel'
    | 'boolean'
    | 'textarea'
    | 'segment';
  /** disabled=true인 항목은 목록에 보이되 선택할 수 없다(권한 밖 선택지를 감추는 대신 흐리게). */
  options?: { value: string; label: string; disabled?: boolean }[];
  /** select를 묶음으로 보여 줄 때(예: 직원을 소속 팀별로) — 주면 options 대신 쓴다 */
  optionGroups?: {
    label: string;
    options: { value: string; label: string; disabled?: boolean }[];
  }[];
  placeholder?: string;
  /** type='address'일 때 저장 키 접두('' | 'from' | 'to'). 미지정 시 ''. */
  addrPrefix?: string;
  /** select를 글자로 찾아 고르는 칸으로(직원처럼 고를 것이 많을 때). 비우기(×)도 된다 */
  searchable?: boolean;
  /** true면 입력 불가(값은 유지). 예: 일반 직원의 담당 지점 자동고정. */
  disabled?: boolean;
  /** 필수는 아니지만 "더보기" 뒤로 숨기지 않고 항상 노출. */
  alwaysShow?: boolean;
  /** true면 이 필드와 바로 다음 필드를 한 줄에 절반씩 배치. */
  pairWithNext?: boolean;
  /** 다른 칸 값이 이 중 하나일 때만 보인다(안 보이면 필수 확인·저장에서 빠진다) */
  showWhen?: { field: string; in: string[] };
  /** 다른 칸 값에 따라 선택지를 바꾼다(예: 일반/제휴/전속 → 상품 목록) */
  optionsBy?: {
    field: string;
    /** isNew — 새로 등록된 것에 '새 상품' 태그(searchable일 때) */
    map: Record<string, { value: string; label: string; isNew?: boolean }[]>;
  };
  /** 화면에서만 쓰는 칸 — 저장할 때 보내지 않는다(예: 상품 종류 탭) */
  virtual?: boolean;
  /** 이 칸을 바꾸면 비울 다른 칸들 */
  resets?: string[];
  /** 화면에 보이지 않지만 값은 저장한다(고정값 — 예: 상담 콘솔 접수의 접수경로 '전화') */
  hidden?: boolean;
  /** 바로 다음 칸의 입력을 이 칸과 한 줄에 붙인다(라벨은 이 칸 하나 — 예: 상품 종류 탭 + 상품) */
  joinNext?: boolean;
  /** textarea 줄 수(기본 5) */
  rows?: number;
}

export type BadgeColor = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral';
