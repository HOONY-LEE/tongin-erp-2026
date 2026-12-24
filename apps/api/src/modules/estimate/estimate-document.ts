import {
  ACCESS_LABEL,
  formatPhone,
  summarizeVolume,
  type AccessMethod,
  type EstimateMeta,
  type HandlingBucket,
} from '@tongin/shared';

/**
 * 계약서·견적서 문서(HTML) — A4 2쪽. 견적서·청구서에 흔히 쓰는 짜임:
 *  머리(회사·문서 이름·번호) → 당사자(고객·담당) → 내용 → 금액(항목 → 총 비용 묶음) → 서명, 강조색은 하나(주황).
 *  1쪽 계약서·견적서: 고객·담당 카드, 출발지→도착지·일정, 작업 내용·생활서비스·분해설치(있는 것만), 비용(0원 항목은 뺌), 고객·회사 서명
 *  2쪽 이사물량 견적표: 방별 목록 — 방 이름 띠 아래로 넣은 물품만 한 줄씩(No·품목·메모·처리·CBM), 남는 자리는 여백
 * 브라우저 인쇄(PDF 저장)로 내보내는 것을 전제로 한다.
 */

/** 회사 고정 정보(문서 바닥글) */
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
export interface DocRoom {
  code: string;
  name: string;
  extraSlots: number;
  items: { id: string; name: string }[];
}
export interface EstimateDocInput {
  estimateNo: string;
  contractNo: string | null;
  signedAt: Date | null;
  /** 고객이 링크에서 그린 서명(PNG data URL) */
  signatureImage?: string | null;
  signerName?: string | null;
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
  zones: { id: string; name: string; roomKey: string | null }[];
  lines: DocLine[];
  addons: DocAddon[];
  catalog: DocCatalogOption[];
  rooms: DocRoom[];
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

interface SheetRow {
  label: string;
  memo: string;
  value: number;
  handling: string;
}
interface SheetRoom {
  name: string;
  rows: SheetRow[];
}

/** 방 하나의 견적표 줄 — 방 틀 품목을 순서대로 깔고, 목록 밖 물품은 기타N 칸에 메모(품목명)로 */
function buildRoom(
  name: string,
  room: DocRoom | null,
  lines: DocLine[],
  value: (l: DocLine) => number,
  handlingName: (code: string) => string,
): SheetRoom {
  const rows: SheetRow[] = [];
  const rest: DocLine[] = [];
  if (room) {
    const byItem = new Map<string, SheetRow>();
    const byName = new Map<string, SheetRow>();
    for (const it of room.items) {
      const row = { label: it.name, memo: '', value: 0, handling: '' };
      rows.push(row);
      byItem.set(it.id, row);
      byName.set(it.name, row);
    }
    for (const l of lines) {
      const row = (l.cbmItemId && byItem.get(l.cbmItemId)) || byName.get(l.itemName);
      if (!row) {
        rest.push(l);
        continue;
      }
      // 같은 품목이 여러 줄이면 합치고 메모는 이어 쓴다
      row.value += value(l);
      if (l.memo) row.memo = row.memo ? `${row.memo}, ${l.memo}` : l.memo;
      if (!row.handling) row.handling = handlingName(l.handling);
    }
    const slots = Math.max(room.extraSlots, rest.length);
    for (let i = 0; i < slots; i++) {
      const l = rest[i];
      rows.push({
        label: `기타${i + 1}`,
        memo: l ? [l.itemName, l.memo].filter(Boolean).join(' · ') : '',
        value: l ? value(l) : 0,
        handling: l ? handlingName(l.handling) : '',
      });
    }
  } else {
    for (const l of lines) {
      rows.push({
        label: l.itemName,
        memo: l.memo ?? '',
        value: value(l),
        handling: handlingName(l.handling),
      });
    }
  }
  return { name, rows };
}

/** 처리 방법 표시 — 운반은 조용히, 경유·폐기처럼 다른 처리만 눈에 띄게 */
const handlingTag = (name: string, bucket: string | undefined) =>
  !name
    ? ''
    : `<span class="tag${bucket === 'DISCARD' ? ' t-discard' : bucket === 'TRANSIT' ? ' t-transit' : ''}">${esc(name)}</span>`;

/** 방 하나 — 방 이름 띠(물품 수·소계) 아래로 넣은 물품을 한 줄씩. 빈 칸을 깔지 않는다 */
function roomList(
  r: SheetRoom,
  unitText: string,
  bucketOf: (name: string) => string | undefined,
): string {
  const total = r.rows.reduce((sum, x) => sum + x.value, 0);
  const rows = r.rows
    .map(
      (x, i) =>
        `<tr><td class="c-no">${i + 1}</td><td class="c-nm">${esc(x.label)}</td><td class="c-memo">${esc(x.memo)}</td><td class="c-hd">${handlingTag(x.handling, bucketOf(x.handling))}</td><td class="c-num">${vol(x.value) || '-'}</td></tr>`,
    )
    .join('');
  return `<div class="room"><div class="room-h"><b>${esc(r.name)}</b><span>${r.rows.length}개<i>·</i>${vol(total) || 0} ${unitText}</span></div><table class="grid"><colgroup><col style="width:10mm"><col style="width:56mm"><col><col style="width:22mm"><col style="width:20mm"></colgroup><thead><tr><th class="c-no">No</th><th class="c-nm">품목</th><th class="c-memo">메모</th><th class="c-hd">처리</th><th class="c-num">${unitText}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** 계약서·견적서와 옛 계약서(estimate-legacy-document.ts)가 함께 쓰는 모양 */
export const DOC_CSS = `@page{size:A4;margin:0}
*{box-sizing:border-box}
:root{--ink:#111827;--ink2:#374151;--mute:#6b7280;--faint:#9ca3af;--line:#e5e7eb;--soft:#f8fafc;--brand:#ef7b2b;--brand-soft:#fff4ec}
body{margin:0;background:#e5e7eb;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:var(--ink);font-size:10.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums}
.toolbar{position:sticky;top:0;z-index:2;display:flex;justify-content:center;gap:8px;padding:10px;background:#111827}
.toolbar button{font:inherit;font-size:13px;font-weight:700;padding:8px 18px;border-radius:8px;border:0;cursor:pointer;background:var(--brand);color:#fff}
.page{position:relative;width:210mm;min-height:297mm;margin:16px auto;padding:14mm 14mm 22mm;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.12)}
.page::before{content:'';position:absolute;top:0;left:0;right:0;height:3mm;background:var(--brand)}
/* 머리 — 왼쪽 회사, 오른쪽 문서 이름과 번호 */
.head{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:5mm;margin-bottom:6mm;border-bottom:1px solid var(--ink)}
.brand{display:flex;flex-direction:column;line-height:1.15}
.brand-tag{font-size:8px;color:var(--brand);letter-spacing:.2px}
.brand-name{font-size:20px;font-weight:900;color:var(--brand);letter-spacing:-.5px}
.title{text-align:right}
h1{margin:0;font-size:24px;font-weight:800;letter-spacing:-.8px}
.title-meta{display:flex;gap:10px;justify-content:flex-end;margin-top:3px;font-size:9.5px;color:var(--mute)}
.title-meta b{color:var(--ink);font-weight:700}
.badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:9px;font-weight:700;background:var(--soft);color:var(--mute);border:1px solid var(--line)}
.badge.ok{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
/* 구역 제목 — 번호 + 이름 */
.sec{margin-bottom:5mm}
.sec-h{display:flex;align-items:baseline;gap:6px;margin:0 0 2.5mm;font-size:11.5px;font-weight:800}
.sec-h i{font-style:normal;color:var(--brand);font-size:10px;font-weight:800}
.sec-h small{margin-left:auto;font-size:9px;font-weight:500;color:var(--mute)}
/* 당사자 — 두 칸 카드 */
.cols{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.card{border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.card-k{font-size:9px;font-weight:700;color:var(--mute);margin-bottom:1.5mm}
dl{margin:0}
.kv{display:flex;gap:8px;padding:1mm 0}
.kv dt{width:20mm;flex:none;color:var(--mute)}
.kv dd{margin:0;font-weight:600}
/* 출발지 → 도착지 */
.route{display:grid;grid-template-columns:1fr 8mm 1fr;align-items:stretch}
.arrow{display:grid;place-items:center;color:var(--brand);font-size:16px;font-weight:700}
.place{border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.place-k{font-size:9px;font-weight:700;color:var(--mute)}
.place-a{margin-top:1mm;font-size:11.5px;font-weight:700}
.place-d{color:var(--ink2)}
.place-m{display:flex;gap:6px;margin-top:2mm}
.place-m span{padding:1px 7px;border-radius:4px;background:var(--soft);border:1px solid var(--line);font-size:9.5px;color:var(--ink2)}
/* 일정 — 네 칸, 이사일 강조 */
.dates{display:grid;grid-template-columns:repeat(4,1fr);margin-top:3mm;border:1px solid var(--line);border-radius:6px;overflow:hidden}
.dates div{padding:2.2mm 4mm;border-left:1px solid var(--line)}
.dates div:first-child{border-left:0}
.dates div>span{display:block;font-size:9px;color:var(--mute)}
.dates b{font-size:11.5px}
.dates .hot{background:var(--brand-soft)}
.dates .hot span{color:var(--brand);font-weight:700}
/* 본문 두 칸 — 왼쪽 작업 내용, 오른쪽 금액 */
.body{display:grid;grid-template-columns:1fr 82mm;gap:6mm}
.note{min-height:26mm;padding:3mm 4mm;border-radius:6px;background:var(--soft);border:1px solid var(--line);white-space:pre-wrap;line-height:1.6}
.empty{color:var(--faint)}
.list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.list li{display:flex;gap:8px;align-items:baseline;padding:1.8mm 0;border-bottom:1px solid var(--line)}
.list li b{flex:1;font-weight:600}
.list li span{color:var(--ink2)}
.list li em{font-style:normal;color:var(--mute);min-width:18mm;text-align:right}
.list li .q{font-weight:700}
/* 금액표 — 항목은 가늘게, 합계는 묶어서 크게 */
.price{width:100%;border-collapse:collapse}
.price th,.price td{padding:1.8mm 0;border-bottom:1px solid var(--line);font-size:10.5px}
.price th{text-align:left;font-weight:500;color:var(--ink2)}
.price td{text-align:right;font-weight:600}
.price tr.vol th,.price tr.vol td{color:var(--mute);font-weight:500}
.won{margin-left:2px;font-size:9px;color:var(--mute);font-weight:500}
.total{margin-top:3mm;border-radius:6px;overflow:hidden;border:1px solid var(--ink)}
.total-main{display:flex;justify-content:space-between;align-items:baseline;padding:3mm 4mm;background:var(--ink);color:#fff}
.total-main span{font-size:11px;font-weight:600}
.total-main b{font-size:18px;font-weight:800;letter-spacing:-.3px}
.total-main .won{color:#d1d5db}
.total-sub{display:grid;grid-template-columns:1fr 1fr}
.total-sub div{padding:2.2mm 4mm}
.total-sub div+div{border-left:1px solid var(--line)}
.total-sub div>span{display:block;font-size:9px;color:var(--mute)}
.total-sub b{font-size:13px}
.total-sub .bal b{color:var(--brand)}
.vat{margin-top:1.5mm;text-align:right;font-size:9px;color:var(--mute)}
/* 서명 — 동의 + 고객·회사 두 칸 */
.agree{display:flex;align-items:center;gap:6px;margin-bottom:3mm;font-size:10.5px}
.box{display:inline-grid;place-items:center;width:14px;height:14px;border-radius:3px;border:1.5px solid var(--brand);color:#fff;font-size:10px;line-height:1}
.box.on{background:var(--brand)}
.signs{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.sign{position:relative;height:30mm;border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.sign-k{font-size:9px;font-weight:700;color:var(--mute)}
.sign-n{position:absolute;left:4mm;right:4mm;bottom:3mm;display:flex;justify-content:space-between;align-items:flex-end;padding-top:2mm;border-top:1px dashed var(--line)}
.sign-n b{font-size:11.5px}
.sign-n span{font-size:9px;color:var(--mute)}
.sign img{position:absolute;right:6mm;top:3mm;height:17mm;max-width:50mm;object-fit:contain}
.legal{margin:2mm 0 0;font-size:8.5px;color:var(--mute);line-height:1.5}
.foot{position:absolute;left:14mm;right:14mm;bottom:9mm;display:flex;justify-content:space-between;align-items:center;padding-top:3mm;border-top:1px solid var(--line);font-size:8.5px;color:var(--mute)}
.foot-l{display:flex;gap:12px}
.foot-l b{color:var(--ink)}
/* 2쪽 — 요약 숫자 + 방별 표 */
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-bottom:6mm}
.stat{padding:3mm 4mm;border:1px solid var(--line);border-radius:6px}
.stat>span{display:block;font-size:9px;color:var(--mute)}
.stat b{font-size:16px;font-weight:800}
.stat small{margin-left:2px;font-size:9.5px;color:var(--mute);font-weight:500}
.stat.main{background:var(--ink);border-color:var(--ink);color:#fff}
.stat.main span,.stat.main small{color:#d1d5db}
.room{margin-bottom:5mm;break-inside:avoid}
.room-h{display:flex;justify-content:space-between;align-items:center;padding:2mm 3mm;background:var(--soft);border:1px solid var(--line);border-bottom:0;border-radius:6px 6px 0 0}
.room-h b{font-size:11.5px}
.room-h span{font-size:9.5px;color:var(--mute)}
.room-h i{font-style:normal;margin:0 4px;color:var(--faint)}
.grid{width:100%;border-collapse:collapse;border:1px solid var(--line);border-top:0}
.grid th,.grid td{padding:1.8mm 3mm;border-top:1px solid var(--line);font-size:10px;text-align:left}
.grid th{font-size:9px;font-weight:600;color:var(--mute);background:#fff}
.grid .c-no{text-align:center;color:var(--faint)}
.grid td.c-nm{font-weight:600}
.grid td.c-memo{color:var(--ink2)}
.grid .c-hd{text-align:center}
.grid .c-num{text-align:right}
.grid td.c-num{font-weight:700}
.tag{display:inline-block;padding:0 6px;border-radius:4px;font-size:9px;color:var(--mute);background:var(--soft);border:1px solid var(--line)}
.tag.t-discard{color:#b91c1c;background:#fef2f2;border-color:#fecaca}
.tag.t-transit{color:#1d4ed8;background:#eff6ff;border-color:#bfdbfe}
.ls-empty{padding:20mm 0;text-align:center;color:var(--faint);font-size:12px}
@media print{body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;page-break-after:always}}
`;

export function renderEstimateDocument(d: EstimateDocInput): string {
  const m = d.meta;
  const unit = d.volumeUnit === 'TON' ? 'TON' : 'CBM';
  // 톤 견적은 물품마다 수량을 적고 톤은 합계에서 한 번만
  const unitText = unit === 'TON' ? '수량' : 'CBM';
  const handlingMap = new Map(d.handlings.map((h) => [h.code, h]));
  const handlingName = (code: string) => handlingMap.get(code)?.name ?? code;
  const bucketByName = new Map(d.handlings.map((h) => [h.name, h.bucket]));
  const value = (l: DocLine) => (unit === 'TON' ? n(l.qty) : n(l.cbm));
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
      (c) => [c.name, sumOf((a) => a.addonServiceId === c.id)] as [string, number],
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

  // ── 생활 서비스 — 신청한 것만(종류·요청일) ──
  const svcItems = livingNamed.flatMap((c) => {
    const picked = d.addons.filter((a) => a.addonServiceId === c.id);
    if (!picked.length) return [];
    const kind = picked
      .map((a) =>
        a.variant ? (c.variants?.find((x) => x.value === a.variant)?.label ?? a.variant) : '신청',
      )
      .join(', ');
    const date = picked.find((a) => a.serviceDate)?.serviceDate;
    return [
      `<li><b>${esc(c.name)}</b><span>${esc(kind)}</span><em>${date ? date.toISOString().slice(0, 10) : '날짜 미정'}</em></li>`,
    ];
  });

  // ── 분해·설치 수량 — 수량이 있는 것만 ──
  const assembly = d.catalog.filter((c) => c.groupCode === 'ASSEMBLY');
  const qtyOf = (id: string) =>
    d.addons.filter((a) => a.addonServiceId === id).reduce((s, a) => s + n(a.qty), 0);
  const asmItems = assembly.map((c) => [c.name, qtyOf(c.id)] as const).filter(([, q]) => q > 0);
  const asmTotal = asmItems.reduce((s, [, q]) => s + q, 0);

  // ── 2쪽: 방별 견적표 ──
  // 견적에 넣은 방 순서대로(zones는 sortOrder 순으로 온다), 물품이 있는 방만 · 넣은 물품만(빈 칸을 깔지 않는다)
  const sheet: SheetRoom[] = [];
  for (const z of d.zones) {
    const lines = d.lines.filter((l) => l.zoneId === z.id);
    if (!lines.length) continue;
    sheet.push(buildRoom(z.name, null, lines, value, handlingName));
  }
  const loose = d.lines.filter((l) => !l.zoneId || !d.zones.some((z) => z.id === l.zoneId));
  if (loose.length) sheet.push(buildRoom('방 미지정', null, loose, value, handlingName));

  const itemCount = sheet.reduce((sum, r) => sum + r.rows.length, 0);
  const sheetTotal = sheet.reduce((sum, r) => sum + r.rows.reduce((t, x) => t + x.value, 0), 0);

  const access = (a: string, note: string | null) =>
    a === 'NONE'
      ? '작업조건 미정'
      : `${esc(ACCESS_LABEL[a as AccessMethod] ?? a)}${a === 'ETC' && note ? `(${esc(note)})` : ''}`;
  const serial = d.contractNo ?? d.estimateNo;
  const signed = !!d.signedAt;
  const signedDate = signed
    ? d.signedAt!.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    : '';
  const sigOk =
    !!d.signatureImage && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.signatureImage);

  /** 주소 카드 — 출발지·도착지 */
  const place = (
    label: string,
    a: string | null,
    dt: string | null,
    pyeong: number | null,
    acc: string,
    note: string | null,
  ) =>
    `<div class="place"><div class="place-k">${label}</div><div class="place-a">${a ? esc(a) : '--'}</div>${dt ? `<div class="place-d">${esc(dt)}</div>` : ''}<div class="place-m"><span>${pyeong ?? 0}평</span><span>${access(acc, note)}</span></div></div>`;
  /** 이름표-값 한 칸 */
  const kv = (k: string, val: string) => `<div class="kv"><dt>${k}</dt><dd>${val}</dd></div>`;

  const header = (title: string, sub: string) =>
    `<header class="head"><div class="brand"><span class="brand-tag">마음까지 통하는 사람들</span><span class="brand-name">통인익스프레스</span></div><div class="title"><h1>${title}</h1><div class="title-meta"><span>문서번호 <b>${esc(serial)}</b></span>${sub}</div></div></header>`;
  const footer = (page: number) =>
    `<footer class="foot"><div class="foot-l"><b>${COMPANY.web}</b><span>고객센터 ${COMPANY.callCenter}</span><span>본사 ${COMPANY.headOffice}</span><span>${COMPANY.address}</span></div><div class="foot-r">${page} / 2</div></footer>`;

  const volumeText =
    unit === 'TON'
      ? `${vol(n(d.totalTon)) || 0}톤 · 물품 ${vol(v.moving) || 0} / ${vol(v.transit) || 0} / ${vol(v.discard) || 0}개`
      : `${vol(v.moving) || 0} / ${vol(v.transit) || 0} / ${vol(v.discard) || 0} CBM`;
  // 금액이 0인 항목은 빼고 보여 준다(이사비용은 늘)
  const shownPrices = priceRows.filter(([, a]) => a !== 0);

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>계약서·견적서 ${esc(serial)}</title><style>
${DOC_CSS}</style></head><body>
<div class="toolbar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>

<section class="page">
${header('이사 계약서 · 견적서', `<span>작성 <b>${dash(m.contractDate ?? m.consultDate)}</b></span><span class="badge${signed ? ' ok' : ''}">${signed ? '서명 완료' : '서명 전'}</span>`)}

<div class="sec cols">
<div class="card"><div class="card-k">고객</div><dl>${kv('고객명', dash(m.customerName))}${kv('전화번호', dash(m.customerPhone ? formatPhone(m.customerPhone) : null))}${kv('이사 종류', dash(m.productName))}</dl></div>
<div class="card"><div class="card-k">담당</div><dl>${kv('담당자', dash(m.estimatorName))}${kv('지점', dash(m.orgUnitName))}${kv('연락처', dash(m.estimatorPhone))}</dl></div>
</div>

<div class="sec">
<h2 class="sec-h"><i>01</i>이사 정보</h2>
<div class="route">${place('출발지 (이사 전)', d.fromAddr, d.fromAddrDetail, d.fromPyeong, d.fromAccess, d.fromAccessNote)}<div class="arrow">→</div>${place('도착지 (이사 후)', d.toAddr, d.toAddrDetail, d.toPyeong, d.toAccess, d.toAccessNote)}</div>
<div class="dates"><div><span>접수일</span><b>${dash(m.receivedDate)}</b></div><div><span>상담일</span><b>${dash(m.consultDate)}</b></div><div><span>계약일</span><b>${dash(m.contractDate)}</b></div><div class="hot"><span>이사일</span><b>${dash(m.workDate)}</b></div></div>
</div>

<div class="sec body">
<div>
<h2 class="sec-h"><i>02</i>작업 내용</h2>
<div class="note">${d.workInstructions ? esc(d.workInstructions) : '<span class="empty">작업 지시사항이 없습니다.</span>'}</div>
${svcItems.length ? `<h2 class="sec-h" style="margin-top:4mm">생활 서비스</h2><ul class="list">${svcItems.join('')}</ul>` : ''}
${asmItems.length ? `<h2 class="sec-h" style="margin-top:4mm">분해 · 설치<small>합계 ${asmTotal}개</small></h2><ul class="list">${asmItems.map(([k, q]) => `<li><b>${esc(k)}</b><em class="q">${q}개</em></li>`).join('')}</ul>` : ''}
</div>
<div>
<h2 class="sec-h"><i>03</i>비용</h2>
<table class="price">
<tr class="vol"><th>${unit === 'TON' ? '물량' : '물량 (운반/경유/폐기)'}</th><td>${volumeText}</td></tr>
<tr><th>이사비용</th><td>${n(moveAmount).toLocaleString('ko-KR')}<span class="won">원</span></td></tr>
${shownPrices.map(([k, a]) => `<tr><th>${esc(k)}</th><td>${a.toLocaleString('ko-KR')}<span class="won">원</span></td></tr>`).join('')}
${vatIncluded ? `<tr><th>부가세 (VAT)</th><td>${n(d.vatAmount).toLocaleString('ko-KR')}<span class="won">원</span></td></tr>` : ''}
</table>
<div class="total">
<div class="total-main"><span>총 비용</span><b>${total.toLocaleString('ko-KR')}<span class="won">원</span></b></div>
<div class="total-sub"><div><span>계약금</span><b>${n(d.depositAmount).toLocaleString('ko-KR')}<span class="won">원</span></b></div><div class="bal"><span>잔금</span><b>${n(d.balanceAmount).toLocaleString('ko-KR')}<span class="won">원</span></b></div></div>
</div>
<div class="vat">${vatIncluded ? '부가세 포함 금액입니다.' : '부가세 별도 금액입니다.'}</div>
</div>
</div>

<div class="sec">
<h2 class="sec-h"><i>04</i>계약 확인</h2>
<div class="agree"><span class="box${signed ? ' on' : ''}">${signed ? '✓' : ''}</span>이용약관 및 개인정보 수집·활용에 동의합니다.</div>
<div class="signs">
<div class="sign"><div class="sign-k">고객</div>${sigOk ? `<img src="${d.signatureImage}" alt="서명">` : ''}<div class="sign-n"><b>${esc(d.signerName ?? m.customerName ?? '')}</b><span>${signed ? `전자서명 ${signedDate}` : '(서명)'}</span></div></div>
<div class="sign"><div class="sign-k">회사</div><div class="sign-n"><b>${esc(COMPANY.legalName)}</b><span>담당 ${dash(m.estimatorName)}</span></div></div>
</div>
<p class="legal">※ 고객 서명이 없더라도 계약금이 입금되면 이 계약서·견적서 내용에 동의한 것으로 보아 계약의 효력이 생깁니다.</p>
</div>
${footer(1)}
</section>

<section class="page">
${header('이사물량 견적표', `<span>고객 <b>${dash(m.customerName)}</b></span><span>이사일 <b>${dash(m.workDate)}</b></span>`)}
<div class="stats">
<div class="stat"><span>방</span><b>${sheet.length}</b><small>곳</small></div>
<div class="stat"><span>물품</span><b>${itemCount}</b><small>개</small></div>
<div class="stat"><span>운반 / 경유 / 폐기</span><b>${vol(v.moving) || 0}</b><small>/ ${vol(v.transit) || 0} / ${vol(v.discard) || 0}</small></div>
<div class="stat main"><span>합계</span><b>${vol(sheetTotal) || 0}</b><small>${unitText}</small></div>
</div>
${sheet.length ? sheet.map((r) => roomList(r, unitText, (nm) => bucketByName.get(nm))).join('') : '<div class="ls-empty">넣은 물품이 없습니다.</div>'}
${footer(2)}
</section>
</body></html>`;
}
