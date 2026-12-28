import { TIGER_LOGO } from './document-logo';
import {
  ACCESS_LABEL,
  formatPhone,
  summarizeVolume,
  type AccessMethod,
  type EstimateMeta,
  type HandlingBucket,
} from '@tongin/shared';

/**
 * 계약서·견적서 문서(HTML) — 옛 전자계약시스템의 종이 양식(A4) 그대로.
 *  1쪽 계약서·견적서: 고객·주소·일정·생활서비스 표, 작업 지시, 금액표, 분해·설치 수량, 동의·서명
 *  2쪽~ 물품내역서: 두 단 표(방 이름 세로 칸 · 항목 · 수량 · 부피 · 처리, 방마다 소계). 남는 자리는 '여백 영역'
 * 모든 쪽이 같은 틀(여백·머리·본문 시작과 끝·바닥글)을 쓴다.
 * 브라우저 인쇄(PDF 저장)로 내보내는 것을 전제로 한다.
 */

/** 회사 고정 정보(문서 바닥글) */
/** contract.esignRef 값 — 종이 계약서로 서명한 계약 */
export const PAPER_REF = 'paper';

export const COMPANY = {
  web: 'www.tonginexp.com',
  callCenter: '1899-0123',
  headOffice: '02-3678-0123',
  address: '서울시 서초구 양재동 263-2, 통인빌딩',
  legalName: '주식회사 통인익스프레스',
};

type Num = { toString(): string } | number | string | null | undefined;

export interface DocLine {
  zoneId: string | null;
  cbmItemId: string | null;
  itemName: string;
  cbm: Num;
  ton: Num;
  qty: Num;
  handling: string;
  memo: string | null;
}
export interface DocAddon {
  addonServiceId: string | null;
  name: string;
  variant: string | null;
  serviceDate: Date | null;
  qty: Num;
  amount: Num;
  memo: string | null;
}
export interface DocCatalogOption {
  id: string;
  name: string;
  groupCode: string;
  kind: string;
  variants: { value: string; label: string }[] | null;
}
export interface EstimateDocInput {
  estimateNo: string;
  contractNo: string | null;
  signedAt: Date | null;
  /** 고객이 링크에서 그린 서명(PNG data URL) */
  signatureImage?: string | null;
  signerName?: string | null;
  /** 종이 계약서로 서명한 계약 — 서명 칸에 '종이 계약서'라고 적는다 */
  paperSigned?: boolean;
  meta: EstimateMeta;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  fromPyeong: number | null;
  toPyeong: number | null;
  fromAccess: string;
  fromAccessNote: string | null;
  toAccess: string;
  toAccessNote: string | null;
  volumeUnit: string;
  /** 톤 견적의 전체 톤(합계에서 직접 적은 값) */
  totalTon?: Num;
  moveAmount: Num;
  /** 예전 견적의 이사비용(금액 확정 전 기본가) */
  baseAmount: Num;
  vatMode: string;
  vatAmount: Num;
  totalAmount: Num;
  depositAmount: Num;
  balanceAmount: Num;
  workInstructions: string | null;
  /** 견적 메모 — 작업 지시사항 아래에 이어서 나온다 */
  memo: string | null;
  zones: { id: string; name: string; roomKey: string | null }[];
  lines: DocLine[];
  addons: DocAddon[];
  catalog: DocCatalogOption[];
  handlings: { code: string; name: string; bucket: string }[];
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;',
  );
const n = (v: Num) => (v == null || v === '' ? 0 : Number(v));
/** 소수 한 자리까지(부동소수 오차 정리), 0이면 빈칸 */
const vol = (v: number) => (v ? String(Math.round(v * 100) / 100) : '');
const dash = (v: unknown) => (v == null || v === '' ? '--' : esc(v));

/** 글자 폭 어림(em) — 한글 0.88, 빈칸 0.28, 영문·숫자·기호 0.58 */
const textEm = (s: string) =>
  [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 0.88 : c === ' ' ? 0.28 : 0.58), 0);

/* ── 쪽 크기(mm) — 모든 쪽이 같은 자리에서 시작하고 끝난다 ── */
/** 본문(머리 아래 ~ 바닥글 위) 높이 */
const BODY_H = 250;
/** 물품내역서 단 — 머리줄과 그 아래 틈을 뺀 높이(테두리 두께만큼 조금 남겨 둔다) */
const COL_H = BODY_H - 9 - 1.5;
const ROW_H = 6.1;
/** 항목 이름이 넘쳐 한 줄 더 쓸 때 */
const LINE_H = 3.8;
const ROOM_GAP = 1;
/** 항목 칸 한 줄에 들어가는 글자 폭(em) */
const NAME_EM = 16;
/** 계약서에만 짧게 적는 서비스 이름 — 상품 이름은 그대로 둔다 */
const SHORT_NAME: Record<string, string> = {
  '탈취살균(새집증후군)서비스': '탈취살균서비스',
  '무브제 디렉터 상담': '무브제 상담',
};
const shortName = (s: string) => SHORT_NAME[s] ?? s;

interface SheetRow {
  name: string;
  memo: string;
  qty: number;
  volume: number;
  handling: string;
  h: number;
}
interface SheetRoom {
  name: string;
  rows: SheetRow[];
}
interface Column {
  html: string;
  used: number;
}

/** 방 이름 — 세로 칸 높이에 맞춰 글자를 줄이고, 그래도 길면 두 줄로 */
function roomName(name: string, h: number): string {
  const len = [...name].length;
  const px = [12, 11, 10, 9, 8].find((s) => len * s * 1.15 * 0.2646 <= h - 1) ?? 7;
  return `<div class="rn" style="height:${h.toFixed(2)}mm;font-size:${px}px">${esc(name)}</div>`;
}

/**
 * 방별 물품을 단에 차례로 채운다 — 남은 자리에 다 안 들어가면 이어서 다음 단으로.
 * 새 단이면 통째로 들어가는 방인데 남은 자리가 얼마 없으면 나누지 않고 넘긴다.
 */
function layoutRooms(rooms: SheetRoom[], isTon: boolean, totalText: string): Column[] {
  const cols: Column[] = [{ html: '', used: 0 }];
  const last = () => cols[cols.length - 1];
  const next = () => cols.push({ html: '', used: 0 });
  const volume = (v: number) => (isTon || !v ? '-' : v.toFixed(2));
  const qty = (v: number) => String(Math.round(v * 100) / 100);

  for (const room of rooms) {
    const full = room.rows.reduce((h, r) => h + r.h, ROW_H);
    const free = COL_H - last().used;
    if (last().used && full > free && full <= COL_H && free < COL_H * 0.4) next();
    let i = 0;
    while (i < room.rows.length) {
      const left = COL_H - last().used;
      let h = 0;
      let end = i;
      while (end < room.rows.length && h + room.rows[end].h <= left) h += room.rows[end++].h;
      let done = end === room.rows.length;
      // 소계는 물품과 떨어뜨리지 않는다
      if (done && h + ROW_H > left) {
        h -= room.rows[--end].h;
        done = false;
      }
      if (end <= i) {
        next();
        continue;
      }
      if (done) h += ROW_H;
      const span = end - i + (done ? 1 : 0);
      const label = roomName(i ? `${room.name}(이어서)` : room.name, h);
      const rows = room.rows
        .slice(i, end)
        .map(
          (r, k) =>
            `<tr style="height:${r.h}mm">${k ? '' : `<th class="rc" rowspan="${span}">${label}</th>`}<td class="nm">${esc(r.name)}${r.memo ? ` <small>${esc(r.memo)}</small>` : ''}</td><td>${qty(r.qty)}</td><td>${volume(r.volume)}</td><td>${esc(r.handling)}</td></tr>`,
        )
        .join('');
      const sub = done
        ? `<tr class="sub" style="height:${ROW_H}mm"><th>소 계</th><td>${qty(room.rows.reduce((s, r) => s + r.qty, 0))}</td><td>${volume(room.rows.reduce((s, r) => s + r.volume, 0))}</td><td></td></tr>`
        : '';
      last().html += `<table class="items">${ITEM_COLS}${rows}${sub}</table>`;
      last().used += h + ROOM_GAP;
      i = end;
      if (!done) next();
    }
  }
  // 방이 둘 이상이면 맨 끝에 전체 합계
  if (rooms.length > 1) {
    if (last().used + ROW_H > COL_H) next();
    const all = rooms.flatMap((r) => r.rows);
    last().html += `<table class="items">${ITEM_COLS}<tr class="sub" style="height:${ROW_H}mm"><th colspan="2">합 계</th><td>${qty(all.reduce((s, r) => s + r.qty, 0))}</td><td>${totalText}</td><td></td></tr></table>`;
    last().used += ROW_H + ROOM_GAP;
  }
  return cols;
}
const ITEM_COLS =
  '<colgroup><col style="width:7%"><col><col style="width:14%"><col style="width:14%"><col style="width:14%"></colgroup>';

/** 단 하나 — 남은 자리는 회색 '여백 영역' */
function columnHtml(c: Column | undefined): string {
  const rest = COL_H - (c?.used ?? 0);
  return `<div class="col"><table class="items ch">${ITEM_COLS}<tr><th colspan="2">항목</th><th>수량</th><th>부피</th><th>처리</th></tr></table>${c?.html ?? ''}${rest > 2 ? `<div class="blank">${rest > 8 ? `<span${rest > 32 ? '' : ' class="h"'}>여백 영역</span>` : ''}</div>` : ''}</div>`;
}

const DOC_CSS = `@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e5e7eb;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#111;font-size:12px;line-height:1.3;-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%;font-variant-numeric:tabular-nums}
.toolbar{position:sticky;top:0;z-index:2;display:flex;justify-content:center;gap:8px;padding:10px;background:#111827}
.toolbar button{font:inherit;font-size:13px;font-weight:700;padding:8px 18px;border-radius:8px;border:0;cursor:pointer;background:#ef7b2b;color:#fff}
/* 쪽 — 머리 22mm · 본문 250mm · 바닥글. 1쪽과 물품내역서가 같은 틀 */
.page{position:relative;display:flex;flex-direction:column;width:210mm;min-height:297mm;margin:16px auto;padding:0 7mm;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.12)}
.head{position:relative;flex:none;display:flex;justify-content:space-between;align-items:flex-end;height:22mm;padding-bottom:4.6mm}
.logo{display:flex;align-items:center;gap:1.2mm;color:#f26522}
.logo img{width:11.5mm;height:11.5mm}
.logo small{display:block;margin-bottom:.4mm;font-size:7.5px;font-weight:600}
.logo b{display:block;font-size:19px;font-weight:900;letter-spacing:-.6px;line-height:1.1}
h1{margin:0;font-size:27px;font-weight:800;letter-spacing:-1px;line-height:1.15}
.date{position:absolute;right:0;bottom:.6mm;font-size:10.5px}
.main{flex:1 0 ${BODY_H}mm;display:flex;flex-direction:column}
.foot{flex:none;display:flex;align-items:center;gap:7mm;height:17mm;font-size:9px;color:#555}
.foot b{color:#111}
.serial{margin-left:auto;width:37mm;padding:1.2mm 0;border:1px solid #999;background:#fafafa;text-align:center;font-size:9.5px;color:#111}
.no{flex:none;height:7mm;text-align:center;font-size:9.5px;color:#555}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{padding:0 1.5mm;text-align:center;font-weight:600;overflow-wrap:anywhere}
th{background:#ebebeb}
/* 1쪽 — 위쪽 표 */
.t{flex:none;margin-bottom:4.4mm;border-top:2px solid #111}
.t tr{height:9.2mm}
.t th,.t td{border:1px solid #bbb;border-top:0}
.t th:first-child{border-left:0}
.t td:last-child{border-right:0}
.t td.addr{padding:0 2.6mm;text-align:left}
.who{border-bottom:2px solid #111}
.who th,.who td{border-right:0;border-left:0}
.who tr:last-child>*{border-bottom:0}
.who th:nth-child(n+3){border-left:1px solid #111}
.svc{margin-bottom:3.2mm}
.svc tr{height:7mm}
.svc th,.svc td{font-size:11px}
.svc td:nth-child(3n){padding:0;font-size:10px;white-space:nowrap}
.svc th.s{font-size:9.5px}
.svc th:nth-child(n+4){border-left-color:#555}
/* 1쪽 — 아래 두 단 */
.mid{flex:1;display:grid;grid-template-columns:113mm 1fr;gap:4.4mm}
.left,.right{display:flex;flex-direction:column;min-width:0}
.note{flex:1;padding:3mm 2.6mm;border:1px solid #999;border-radius:1.6mm;background:#fafafa;font-weight:500;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere}
.asm{flex:none;margin-top:4.4mm;border-top:2px solid #111;border-left:2px solid #111}
.asm tr{height:7.4mm}
.asm th,.asm td{border:1px solid #aaa;font-size:11px}
.asm th{padding:0 .6mm;background:#f7f7f7}
.asm th.s{font-size:9.5px}
.price{flex:1;display:flex;flex-direction:column;border-top:2px solid #111;border-bottom:2px solid #111;border-left:1px solid #111}
.p{flex:1 0 6mm;display:grid;grid-template-columns:45% 1fr;border-top:1px solid #ccc}
.p:first-child{border-top:0}
.p span,.p b{display:flex;align-items:center;padding:0 2.6mm}
.p span{background:#ebebeb;font-size:11.5px;font-weight:600}
.p b{justify-content:flex-end;gap:1mm;font-size:13px;font-weight:700;text-align:right}
.p small{font-size:11px;font-weight:400;color:#555}
.p.big{flex-grow:1.3;flex-basis:7.6mm}
.p.big span{font-size:14px;font-weight:700}
.p.big b{font-size:14.5px}
.p.first{border-top:1.5px solid #111}
.agree{flex:none;display:flex;justify-content:space-between;align-items:center;height:11mm;padding-right:2.4mm;border-bottom:2px solid #111;font-size:12.5px;font-weight:500}
.box{display:grid;place-items:center;width:4.4mm;height:4.4mm;border:1.5px solid #f58237;border-radius:.8mm;font-size:11px;font-weight:800;color:#fff}
.box.on{background:#f58237}
.sign{position:relative;flex:none;height:18mm;padding-top:3mm;border-bottom:2px solid #111;font-size:13px;font-weight:500}
.sign img{position:absolute;top:1mm;right:6mm;max-width:46mm;height:13mm;object-fit:contain}
.sign span{position:absolute;right:0;bottom:.8mm;font-size:8.5px;color:#666}
.legal{flex:none;margin:1.2mm 0 0;font-size:7.5px;line-height:1.35;color:#666}
/* 물품내역서 — 두 단 */
.cols{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:1.6mm}
.col{display:flex;flex-direction:column;min-width:0}
.items{flex:none;margin-bottom:${ROOM_GAP}mm}
.items th,.items td{padding:0 .6mm;border:1px solid #333;font-size:11px;font-weight:500;line-height:${LINE_H}mm}
.items th{background:#f2f2f2}
.items td.nm{padding:0 1.6mm;text-align:left;word-break:break-all}
.items td small{font-size:9.5px;color:#666}
.items.ch tr{height:7mm}
.items.ch th{font-size:12px;font-weight:700}
.items .sub th{font-size:12px;font-weight:700}
.items th.rc{padding:0}
.rn{display:flex;align-items:center;justify-content:center;margin:0 auto;overflow:hidden;writing-mode:vertical-rl;text-orientation:upright;line-height:1.15;font-weight:600}
.blank{flex:1;display:grid;place-items:center;border:1px solid #333;background:#f2f2f2}
.blank span{writing-mode:vertical-rl;text-orientation:upright;font-size:19px;letter-spacing:2px;word-spacing:-14px;color:#666}
.blank .h{writing-mode:horizontal-tb;word-spacing:0;font-size:15px}
@media print{body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;page-break-after:always}.page:last-child{page-break-after:auto}}
`;

export function renderEstimateDocument(d: EstimateDocInput): string {
  const m = d.meta;
  const unit = d.volumeUnit === 'TON' ? 'TON' : 'CBM';
  const isTon = unit === 'TON';
  const handlingMap = new Map(d.handlings.map((h) => [h.code, h.name]));
  const v = summarizeVolume(d.lines, {
    unit,
    buckets: Object.fromEntries(d.handlings.map((h) => [h.code, h.bucket as HandlingBucket])),
  });

  // ── 금액 — 옵션은 카탈로그 묶음(사다리차·분해설치·생활서비스·기타)별로 ──
  const catalog = new Map(d.catalog.map((c) => [c.id, c]));
  const groupOf = (a: DocAddon) =>
    (a.addonServiceId && catalog.get(a.addonServiceId)?.groupCode) || 'LIVING_ETC';
  const sumOf = (pred: (a: DocAddon) => boolean) =>
    d.addons.filter(pred).reduce((s, a) => s + n(a.amount), 0);
  const living = d.catalog.filter((c) => c.groupCode === 'LIVING');
  const livingNamed = living.filter((c) => c.name !== '기타서비스');
  const etcServiceIds = new Set(living.filter((c) => c.name === '기타서비스').map((c) => c.id));
  const storageIds = new Set(
    d.catalog.filter((c) => c.groupCode === 'ETC' && c.kind !== 'VOLUME').map((c) => c.id),
  );
  const priceRows: [string, number][] = [
    ['사다리차 비용', sumOf((a) => groupOf(a) === 'LADDER')],
    ['옵션 비용', sumOf((a) => groupOf(a) === 'ASSEMBLY')],
    ...livingNamed.map(
      (c) => [shortName(c.name), sumOf((a) => a.addonServiceId === c.id)] as [string, number],
    ),
    [
      '기타서비스',
      sumOf(
        (a) =>
          !a.addonServiceId ||
          etcServiceIds.has(a.addonServiceId) ||
          !catalog.has(a.addonServiceId),
      ),
    ],
    ['보관비용', sumOf((a) => !!a.addonServiceId && storageIds.has(a.addonServiceId))],
  ];
  const optionTotal = d.addons.reduce((s, a) => s + n(a.amount), 0);
  const moveAmount = d.moveAmount ?? d.baseAmount;
  const vatIncluded = d.vatMode === 'INCLUDED';
  const total = d.totalAmount != null ? n(d.totalAmount) : n(moveAmount) + optionTotal;

  // ── 생활 서비스 신청 현황(종류·요청일) — 3개씩 한 줄 ──
  const small = (s: string, max: number) => ([...s].length > max ? ' class="s"' : '');
  const svcCells = livingNamed.map((c) => {
    const picked = d.addons.filter((a) => a.addonServiceId === c.id);
    const kind = picked
      .map((a) =>
        a.variant ? (c.variants?.find((x) => x.value === a.variant)?.label ?? a.variant) : '신청',
      )
      .join(', ');
    const date = picked.find((a) => a.serviceDate)?.serviceDate;
    return `<th${small(shortName(c.name), 7)}>${esc(shortName(c.name))}</th><td>${esc(kind) || '-'}</td><td>${date ? date.toISOString().slice(0, 10) : '-'}</td>`;
  });
  const svcRows: string[] = [];
  for (let i = 0; i < svcCells.length; i += 3) {
    const row = svcCells.slice(i, i + 3);
    while (row.length < 3) row.push('<th></th><td></td><td></td>');
    svcRows.push(`<tr>${row.join('')}</tr>`);
  }
  const cleaningIds = new Set(living.filter((c) => c.name.includes('청소')).map((c) => c.id));
  const cleaningDate = d.addons.find(
    (a) => a.serviceDate && a.addonServiceId && cleaningIds.has(a.addonServiceId),
  )?.serviceDate;

  // ── 분해·설치 수량 — 카탈로그 순서대로 세로로, 마지막 칸은 옵션 합계 ──
  const qtyOf = (id: string) =>
    d.addons.filter((a) => a.addonServiceId === id).reduce((s, a) => s + n(a.qty), 0);
  const asmCells: [string, number][] = d.catalog
    .filter((c) => c.groupCode === 'ASSEMBLY')
    .map((c) => [c.name, qtyOf(c.id)]);
  asmCells.push(['옵션 합계', asmCells.reduce((s, [, q]) => s + q, 0)]);
  const asmLen = Math.ceil(asmCells.length / 3);
  const asmRows = Array.from({ length: asmLen }, (_, r) =>
    [0, 1, 2]
      .map((c) => asmCells[c * asmLen + r])
      .map((x) =>
        x
          ? `<th${small(x[0], 7)}>${esc(x[0])}</th><td>${vol(x[1]) || 0}</td>`
          : '<th></th><td></td>',
      )
      .join(''),
  );

  // ── 물품내역서 — 견적에 넣은 방 순서대로, 물품이 있는 방만 ──
  const toRoom = (name: string, lines: DocLine[]): SheetRoom => ({
    name,
    rows: lines.map((l) => {
      const memo = l.memo?.trim() ?? '';
      const lineCount = Math.ceil(
        (textEm(l.itemName) + (memo ? textEm(memo) * 0.87 + 0.5 : 0)) / NAME_EM,
      );
      return {
        name: l.itemName,
        memo,
        qty: n(l.qty),
        volume: n(l.cbm),
        handling: handlingMap.get(l.handling) ?? l.handling,
        h: ROW_H + Math.max(0, lineCount - 1) * LINE_H,
      };
    }),
  });
  const rooms = d.zones
    .map((z) =>
      toRoom(
        z.name,
        d.lines.filter((l) => l.zoneId === z.id),
      ),
    )
    .filter((r) => r.rows.length);
  const loose = d.lines.filter((l) => !l.zoneId || !d.zones.some((z) => z.id === l.zoneId));
  if (loose.length) rooms.push(toRoom('방 미지정', loose));
  const sum = d.lines.reduce((s, l) => s + n(l.cbm), 0);
  const columns = layoutRooms(
    rooms,
    isTon,
    isTon ? `${vol(n(d.totalTon)) || 0}톤` : sum.toFixed(2),
  );

  const access = (a: string, note: string | null) =>
    a === 'NONE'
      ? '-'
      : `${esc(ACCESS_LABEL[a as AccessMethod] ?? a)}${a === 'ETC' && note ? `(${esc(note)})` : ''}`;
  const addr = (a: string | null, dt: string | null) =>
    a ? `${esc(a)}${dt ? `, ${esc(dt)}` : ''}` : '--';
  const serial = d.contractNo ?? d.estimateNo;
  const signed = !!d.signedAt;
  const signedText = signed
    ? `${esc(d.signerName ?? m.customerName ?? '')} · ${d.paperSigned ? '종이 계약서' : '전자서명'} ${d.signedAt!.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })}`
    : '';
  const sigOk =
    !!d.signatureImage && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.signatureImage);
  const docDate = (m.contractDate ?? m.consultDate ?? m.receivedDate)?.replace(/-/g, '.');

  /** 왼쪽 칸 — 작업 지시사항과 메모. 길면 글자를 줄여 한 쪽에 담는다(그래도 넘치면 쪽이 늘어난다) */
  const note = [d.workInstructions, d.memo]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join('\n\n');
  const noteLimit = 122 - Math.max(0, svcRows.length - 2) * 7 - Math.max(0, asmLen - 4) * 7.4;
  const notePx =
    [13, 12, 11, 10, 9, 8].find((px) => {
      const perLine = 106 / (px * 0.2646);
      const count = note
        .split('\n')
        .reduce((s, x) => s + Math.max(1, Math.ceil(textEm(x) / perLine)), 0);
      return count * px * 1.35 * 0.2646 <= noteLimit;
    }) ?? 7;

  /** 모든 쪽이 같은 틀 */
  const page = (no: number, title: string, body: string, date = '') =>
    `<section class="page"><header class="head"><div class="logo"><img src="${TIGER_LOGO}" alt=""><div><small>마음까지 통하는 사람들 ~</small><b>통인익스프레스</b></div></div><h1>${title}</h1>${date ? `<div class="date">DATE : ${esc(date)}</div>` : ''}</header><div class="main">${body}</div><footer class="foot"><b>${COMPANY.web}</b><span>고객센터: ${COMPANY.callCenter}</span><span>본사: ${COMPANY.headOffice}</span><span>${COMPANY.address}</span><div class="serial">SERIAL NO.<br>${esc(serial)}</div></footer><div class="no">- ${no} -</div></section>`;
  const price = (label: string, value: string, cls = '') =>
    `<div class="p${cls}"><span>${label}</span><b>${value}</b></div>`;
  const won = (x: Num) => `${n(x).toLocaleString('ko-KR')}<small>₩</small>`;
  const volume = `${vol(v.moving) || 0} / ${vol(v.transit) || 0} / ${vol(v.discard) || 0}`;

  const first = `<table class="t who"><colgroup><col style="width:10.7%"><col style="width:17.9%"><col style="width:13.5%"><col style="width:26.8%"><col style="width:13.5%"><col></colgroup>
<tr><th>고객명</th><td>${dash(m.customerName)}</td><th>이사종류</th><td>${dash(m.productName)}</td><th>전화번호</th><td>${dash(m.customerPhone ? formatPhone(m.customerPhone) : null)}</td></tr>
<tr><th>담당자</th><td>${dash(m.estimatorName)}</td><th>지점명</th><td>${dash(m.orgUnitName)}</td><th>담당자 연락처</th><td>${dash(m.estimatorPhone ? formatPhone(m.estimatorPhone) : null)}</td></tr>
</table>
<table class="t"><colgroup><col style="width:15%"><col><col style="width:12.8%"><col style="width:11.2%"><col style="width:11.2%"></colgroup>
<tr><th>이사 전 주소</th><td class="addr">${addr(d.fromAddr, d.fromAddrDetail)}</td><th>작업조건 (전)</th><td>${d.fromPyeong ?? 0}(평)</td><td>${access(d.fromAccess, d.fromAccessNote)}</td></tr>
<tr><th>이사 후 주소</th><td class="addr">${addr(d.toAddr, d.toAddrDetail)}</td><th>작업조건 (후)</th><td>${d.toPyeong ?? 0}(평)</td><td>${access(d.toAccess, d.toAccessNote)}</td></tr>
</table>
<table class="t"><colgroup>${'<col style="width:8.3%"><col style="width:16.7%">'.repeat(4)}</colgroup>
<tr><th>접수일</th><td>${dash(m.receivedDate)}</td><th>상담일</th><td>${dash(m.consultDate)}</td><th>계약일</th><td>${dash(m.contractDate)}</td><th>이사일</th><td>${dash(m.workDate)}</td></tr>
<tr><th>포장일</th><td>--</td><th>운반일</th><td>--</td><th>청소일</th><td>${dash(cleaningDate?.toISOString().slice(0, 10))}</td><th></th><td></td></tr>
</table>
${svcRows.length ? `<table class="t svc"><colgroup>${'<col style="width:12.8%"><col style="width:9.3%"><col>'.repeat(3)}</colgroup>${svcRows.join('')}</table>` : ''}
<div class="mid">
<div class="left"><div class="note" style="font-size:${notePx}px">${esc(note)}</div>
<table class="asm"><colgroup>${'<col style="width:19.6%"><col>'.repeat(3)}</colgroup>${asmRows.map((r) => `<tr>${r}</tr>`).join('')}</table></div>
<div class="right"><div class="price">
${isTon ? price('물량', `${vol(n(d.totalTon)) || 0}<small>톤</small>`) + price('물품 수(운반/경유/폐기)', `${volume}<small>개</small>`) : price('물량(운반/경유/폐기)', `${volume}<small>cbm</small>`)}
${price('이사비용', won(moveAmount))}
${priceRows.map(([k, a]) => price(esc(k), won(a))).join('')}
${price('부가세(VAT)', vatIncluded ? won(d.vatAmount) : '부가세 별도')}
${price('총 비용', won(total), ' big first')}
${price('계약금', won(d.depositAmount), ' big')}
${price('잔금', won(d.balanceAmount), ' big')}
</div>
<div class="agree" data-sign-area>이용약관 및 개인정보 수집/활용 동의<i data-sign-box class="box${signed ? ' on' : ''}" style="font-style:normal">${signed ? '✓' : ''}</i></div>
<div class="sign" data-sign-area data-sign>고객서명${sigOk ? `<img src="${d.signatureImage}" alt="서명">` : ''}<span data-sign-text>${signedText}</span></div>
<p class="legal">※ 고객 서명이 없더라도 계약금이 입금되면 이 계약서·견적서 내용에 동의한 것으로 보아 계약의 효력이 생깁니다.</p></div>
</div>`;

  const itemPages: string[] = [];
  for (let i = 0; i < columns.length; i += 2) {
    const no = i / 2 + 1;
    itemPages.push(
      page(
        no + 1,
        `물품내역서 ${no}`,
        `<div class="cols">${columnHtml(columns[i])}${columnHtml(columns[i + 1])}</div>`,
        docDate,
      ),
    );
  }

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>계약서·견적서 ${esc(serial)}</title><style>
${DOC_CSS}</style></head><body>
<div class="toolbar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>
${page(1, '계약서 • 견적서', first)}
${itemPages.join('\n')}
</body></html>`;
}
