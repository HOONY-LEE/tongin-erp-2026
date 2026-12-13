import {
  B2B_COST_SECTIONS,
  b2bSheetTotals,
  formatPhone,
  type B2bCostSection,
} from '@tongin/shared';

/**
 * 기업이전 견적 문서(HTML) — 옛 전자계약시스템 '기업이전 견적서' 미리보기와 같은 묶음.
 *  1쪽 견적서: 수신(고객사)·발신(본사) · 제목 · 내용(산출내역서 장마다 한 줄) · 상세 작업내역 · 일정·주소·부대조건 · 서명
 *  물품내역서: 물품정보 장마다 한 쪽(공간별 항목·수량·부피·처리, 공간 소계)
 *  용역비 산출내역서: 산출내역서 장마다 한 쪽(재료비·차량비·노무비·기타 → 합계 … 견적가)
 * 브라우저 인쇄(PDF 저장)를 전제로 한다. 가정이사 문서(estimate-document.ts)와 같은 머리·바닥 모양.
 */

const COMPANY = {
  web: 'www.tonginexp.com',
  callCenter: '1899-0123',
  headOffice: '02-3678-0123',
  address: '서울시 서초구 양재동 263-2, 통인빌딩',
  legalName: '주식회사 통인익스프레스',
};

type Num = { toString(): string } | number | string | null | undefined;
const n = (v: Num) => (v == null || v === '' ? 0 : Number(v));
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;',
  );
const won = (v: number) => Math.round(v).toLocaleString('ko-KR');
const cbm = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : '');
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dayW = (d: Date | null | undefined) => (d ? `${day(d)}(${WEEK[d.getUTCDay()]})` : '');
const phone = (v: string | null | undefined) => (v ? formatPhone(v) : '');

const SECTION_LABEL: Record<B2bCostSection, string> = {
  MATERIAL: '1. 재료비',
  VEHICLE: '2. 차량비',
  LABOR: '3. 노무비',
  ETC: '4. 기타',
};

interface Addr {
  zipcode?: string | null;
  addr?: string | null;
  addrDetail?: string | null;
}
export interface CorpDocInput {
  estimateNo: string;
  contractNo: string | null;
  vatMode: string;
  signedAt: Date | null;
  signatureImage?: string | null;
  signerName?: string | null;
  basic: {
    clientCompany: string | null;
    clientContact: string | null;
    clientPhone: string | null;
    clientEmail: string | null;
    hqCompany: string | null;
    hqContact: string | null;
    hqPhone: string | null;
    hqEmail: string | null;
    title: string | null;
    workDate1: Date | null;
    workDate2: Date | null;
    quoteDate: Date | null;
    conditions: string | null;
    addresses: unknown;
    workDetail1: string | null;
    workDetail2: string | null;
  } | null;
  spaces: {
    sheetNo: number;
    name: string;
    items: { category: string; name: string; unitCbm: Num; qty: number; handling: string }[];
  }[];
  sheets: {
    sheetNo: number;
    itemName: string | null;
    workType: string | null;
    workContent: string | null;
    note: string | null;
    overheadRate: Num;
    adminRate: Num;
    profitRate: Num;
    quotedOverride: Num;
    rows: {
      section: string;
      name: string | null;
      spec: string | null;
      qty: Num;
      unit: string | null;
      unitPrice: Num;
      note: string | null;
    }[];
  }[];
  handlings: { code: string; name: string }[];
}

const addrLine = (a?: Addr | null) =>
  a?.addr
    ? `${esc(a.addr)}${a.addrDetail ? ` ${esc(a.addrDetail)}` : ''}${a.zipcode ? ` (${esc(a.zipcode)})` : ''}`
    : '';

export function renderCorpDocument(d: CorpDocInput): string {
  const b = d.basic;
  const serial = d.contractNo ?? d.estimateNo;
  const handling = new Map(d.handlings.map((h) => [h.code, h.name]));
  const signed = !!d.signedAt;

  const sheets = d.sheets.map((s) => ({
    ...s,
    totals: b2bSheetTotals({
      rows: s.rows.map((r) => ({ section: r.section, qty: n(r.qty), unitPrice: n(r.unitPrice) })),
      overheadRate: n(s.overheadRate),
      adminRate: n(s.adminRate),
      profitRate: n(s.profitRate),
      quotedOverride: s.quotedOverride == null ? null : n(s.quotedOverride),
    }),
  }));
  const total = sheets.reduce((a, s) => a + s.totals.quoted, 0);
  const itemSheetNos = [...new Set(d.spaces.map((s) => s.sheetNo))].sort((a, c) => a - c);
  const addresses = (Array.isArray(b?.addresses) ? b.addresses : []) as {
    from?: Addr;
    to?: Addr;
  }[];

  const header = (title: string, right = '') =>
    `<header class="head"><div class="logo"><span class="tag">마음까지 통하는 사람들 ~</span><span class="brand">통인익스프레스</span></div><div class="ttl"><h1>${title}</h1>${right}</div></header>`;
  let pageNo = 0;
  const footer = () =>
    `<footer class="foot"><b>${COMPANY.web}</b><span>고객센터: ${COMPANY.callCenter}</span><span>본사: ${COMPANY.headOffice}</span><span>${COMPANY.address}</span><div class="serial">SERIAL NO.<br>${esc(serial)}</div></footer><div class="pageno">- ${++pageNo} -</div>`;

  // ── 1쪽 견적서 ──
  const contentRows = sheets.length
    ? sheets
        .map(
          (s) =>
            `<tr><td>${esc(s.itemName)}</td><td>${esc(s.workType)}</td><td>${esc(s.workContent)}</td><td class="r">${won(s.totals.quoted)}</td><td>${esc(s.note)}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="5" class="muted">-</td></tr>';
  const addrRows = addresses
    .filter((a) => a.from?.addr || a.to?.addr)
    .map(
      (a, i) =>
        `<tr><th>작업주소${i + 1}</th><td class="l">출발 : ${addrLine(a.from) || '-'}<br>도착 : ${addrLine(a.to) || '-'}</td></tr>`,
    )
    .join('');
  const attach = [
    itemSheetNos.length ? `물품내역서 ${itemSheetNos.length}장` : '',
    sheets.length ? `용역비 산출내역서 ${sheets.length}장` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const sigImg =
    d.signatureImage && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.signatureImage)
      ? `<img class="sig" src="${d.signatureImage}" alt="서명">`
      : '';

  const quotePage = `<section class="page">
${header('견적서', `<div class="date">DATE : ${esc(day(b?.quoteDate).replace(/-/g, '.'))}</div>`)}
<table class="parties">
<tr><th>수신</th><td>${esc(b?.clientCompany)}</td><th>발신</th><td>${esc(b?.hqCompany)}</td></tr>
<tr><th>담당자</th><td>${esc(b?.clientContact)}</td><th>담당자</th><td>${esc(b?.hqContact)}</td></tr>
<tr><th>TEL</th><td>${esc(phone(b?.clientPhone))}</td><th>TEL</th><td>${esc(phone(b?.hqPhone))}</td></tr>
<tr><th>Email</th><td>${esc(b?.clientEmail)}</td><th>Email</th><td>${esc(b?.hqEmail)}</td></tr>
</table>
<h2>1. 제목: <span>${esc(b?.title)}</span></h2>
<h2>2. 내용</h2>
<table class="grid">
<thead><tr><th style="width:24%">품명</th><th style="width:16%">작업구분</th><th>작업내용</th><th style="width:16%">금액(원)</th><th style="width:12%">비고</th></tr></thead>
<tbody>${contentRows}</tbody>
<tfoot><tr><th colspan="3">합계</th><td class="r b">${won(total)}</td><td>${d.vatMode === 'INCLUDED' ? 'VAT포함' : 'VAT별도'}</td></tr></tfoot>
</table>
<h2>3. 상세 작업 내역</h2>
<div class="details"><div class="box">${esc(b?.workDetail1)}</div><div class="box">${esc(b?.workDetail2)}</div></div>
<h2>4. 작업 일정 및 조건</h2>
<table class="grid cond">
<tr><th style="width:18%">작업 일정</th><td class="l">${esc(dayW(b?.workDate1))}${b?.workDate2 ? `<br>${esc(dayW(b.workDate2))}` : ''}</td></tr>
${addrRows}
<tr><th>부대조건</th><td class="l pre">${esc(b?.conditions)}</td></tr>
</table>
${attach ? `<p class="attach">붙임 &nbsp; 견적서 외 ${esc(attach)}</p>` : ''}
<p class="closing">상기와 같이 견적을 제시합니다.<br><small>We hereby submit Quotation as above.</small></p>
<div class="sign">
<div class="issuer">${COMPANY.legalName}</div>
<div class="line"><span>고객 확인 서명</span>${sigImg}<span class="who">${signed ? `${esc(d.signerName ?? b?.clientContact ?? '')} (전자서명 ${d.signedAt!.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })})` : ''}</span></div>
</div>
${footer()}
</section>`;

  // ── 물품내역서: 물품정보 장마다 한 쪽 ──
  const itemPages = itemSheetNos
    .map((no, idx) => {
      const spaces = d.spaces.filter((s) => s.sheetNo === no);
      let totalQty = 0;
      let totalCbm = 0;
      const blocks = spaces
        .map((s) => {
          const qty = s.items.reduce((a, i) => a + i.qty, 0);
          const vol = s.items.reduce((a, i) => a + n(i.unitCbm) * i.qty, 0);
          totalQty += qty;
          totalCbm += vol;
          const rows = s.items
            .map(
              (i, k) =>
                `<tr>${k === 0 ? `<th class="space" rowspan="${s.items.length + 1}">${esc(s.name)}</th>` : ''}<td class="l">[${esc(i.category)}] ${esc(i.name)}</td><td>${i.qty}</td><td>${cbm(n(i.unitCbm) * i.qty)}</td><td>${esc(handling.get(i.handling) ?? i.handling)}</td></tr>`,
            )
            .join('');
          return `<table class="grid items"><colgroup><col style="width:16%"><col><col style="width:10%"><col style="width:14%"><col style="width:12%"></colgroup><thead><tr><th>공간</th><th>항목</th><th>수량</th><th>부피(CBM)</th><th>처리</th></tr></thead><tbody>${
            s.items.length
              ? rows
              : `<tr><th class="space" rowspan="2">${esc(s.name)}</th><td class="l muted" colspan="4">-</td></tr>`
          }<tr class="sub"><td>소계</td><td>${qty}</td><td>${cbm(vol)}</td><td></td></tr></tbody></table>`;
        })
        .join('');
      return `<section class="page">
${header(`물품내역서 <small>${idx + 1}</small>`)}
${blocks}
<table class="grid totals"><tr><th>공간</th><td>${spaces.length}곳</td><th>물품 수량</th><td>${totalQty}개</td><th>전체 부피</th><td class="b">${cbm(totalCbm)} CBM</td></tr></table>
${footer()}
</section>`;
    })
    .join('');

  // ── 용역비 산출내역서: 장마다 한 쪽 ──
  const costPages = sheets
    .map((s, idx) => {
      const t = s.totals;
      const secRows = B2B_COST_SECTIONS.map((sec) => {
        const rows = s.rows.filter(
          (r) => r.section === sec && (r.name || n(r.qty) || n(r.unitPrice)),
        );
        const body = rows.length
          ? rows
              .map(
                (r) =>
                  `<tr><td class="l">${esc(r.name)}</td><td>${esc(r.spec)}</td><td>${n(r.qty).toLocaleString('ko-KR')}</td><td>${esc(r.unit)}</td><td class="r">${won(n(r.unitPrice))}</td><td class="r">${won(n(r.qty) * n(r.unitPrice))}</td><td>${esc(r.note)}</td></tr>`,
              )
              .join('')
          : '<tr><td class="muted" colspan="7">-</td></tr>';
        return `<tr class="sec"><th colspan="5" class="l">${SECTION_LABEL[sec]}</th><th class="r">${won(t.sections[sec])}</th><th></th></tr>${body}`;
      }).join('');
      const rate = (r: Num) => `${Math.round(n(r) * 10000) / 100}%`;
      return `<section class="page">
${header(`용역비 산출내역서 <small>${idx + 1}</small>`)}
<table class="grid cond">
<tr><th style="width:14%">품명</th><td class="l">${esc(s.itemName)}</td><th style="width:14%">작업구분</th><td class="l">${esc(s.workType)}</td></tr>
<tr><th>작업내용</th><td class="l">${esc(s.workContent)}</td><th>비고</th><td class="l">${esc(s.note)}</td></tr>
</table>
<h2>순용역원가</h2>
<table class="grid cost">
<thead><tr><th style="width:22%">항목</th><th style="width:16%">규격</th><th style="width:8%">수량</th><th style="width:7%">단위</th><th style="width:13%">단가(원)</th><th style="width:15%">금액(원)</th><th>비고</th></tr></thead>
<tbody>${secRows}</tbody>
</table>
<table class="grid sums">
<tr><th>5. 합계</th><td></td><td class="r">${won(t.subtotal)}</td></tr>
<tr><th>6. 공과잡비</th><td>${rate(s.overheadRate)}</td><td class="r">${won(t.overhead)}</td></tr>
<tr><th>7. 일반관리비</th><td>${rate(s.adminRate)}</td><td class="r">${won(t.admin)}</td></tr>
<tr><th>8. 이윤</th><td>${rate(s.profitRate)}</td><td class="r">${won(t.profit)}</td></tr>
<tr><th>9. 총 용역원가</th><td></td><td class="r b">${won(t.totalServiceCost)}</td></tr>
<tr class="quoted"><th>10. 견적가</th><td>${d.vatMode === 'INCLUDED' ? 'VAT포함' : 'VAT별도'}</td><td class="r">${won(t.quoted)}</td></tr>
</table>
${footer()}
</section>`;
    })
    .join('');

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>견적서 ${esc(serial)}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e5e7eb;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#111;font-size:11px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:2;display:flex;justify-content:center;gap:8px;padding:10px;background:#111827}
.toolbar button{font:inherit;font-size:13px;font-weight:700;padding:8px 18px;border-radius:8px;border:0;cursor:pointer;background:#ef7b2b;color:#fff}
.page{position:relative;width:210mm;min-height:297mm;margin:16px auto;padding:10mm 11mm 22mm;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.12)}
.head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6mm}
.logo{display:flex;flex-direction:column;line-height:1.1}
.logo .tag{font-size:8px;color:#ef7b2b}
.logo .brand{font-size:21px;font-weight:900;color:#ef7b2b;letter-spacing:-.5px}
.ttl{text-align:right}
h1{margin:0;font-size:28px;font-weight:900;letter-spacing:-1px}
h1 small{font-size:16px;color:#6b7280}
.date{font-size:11px;color:#374151;margin-top:2px}
h2{margin:5mm 0 2mm;font-size:13px;font-weight:800}
h2 span{font-weight:600}
table{width:100%;border-collapse:collapse}
.parties{border-top:2px solid #111;border-bottom:2px solid #111}
.parties th,.parties td{padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:12px}
.parties th{background:#f3f4f6;width:12%;font-weight:600}
.parties td{width:38%;font-weight:600}
.grid th,.grid td{border:1px solid #d1d5db;padding:5px 6px;text-align:center;font-size:11px}
.grid th{background:#f3f4f6;font-weight:600}
.grid thead th{border-top:2px solid #111}
.grid tfoot th,.grid tfoot td{border-top:1.5px solid #111;font-weight:800}
.grid .l{text-align:left}
.grid .r{text-align:right}
.b{font-weight:800}
.muted{color:#9ca3af}
.pre{white-space:pre-wrap}
.details{display:grid;grid-template-columns:1fr 1fr;gap:3mm}
.details .box{min-height:18mm;border:1px solid #d1d5db;padding:6px 8px;white-space:pre-wrap;font-size:11px;line-height:1.5}
.cond td{line-height:1.6}
.attach{margin:4mm 0 0;font-size:12px}
.closing{margin:8mm 0 4mm;text-align:center;font-size:14px;font-weight:700;line-height:1.6}
.closing small{font-size:10px;font-weight:400;color:#6b7280}
.sign .issuer{text-align:center;font-size:16px;font-weight:900;letter-spacing:1px;margin-bottom:4mm}
.sign .line{display:flex;align-items:center;gap:12px;min-height:20mm;padding:6px 0;border-top:2px solid #111;border-bottom:2px solid #111;font-size:12px}
.sign .sig{height:18mm;max-width:55mm;object-fit:contain;margin-left:auto}
.sign .who{flex:1;text-align:right;color:#374151}
.items{margin-bottom:4mm;break-inside:avoid}
.items .space{background:#fff7ed;font-weight:700}
.items td:nth-child(n){font-size:10px}
.items tr.sub td{background:#f9fafb;font-weight:700}
.totals{margin-top:3mm}
.totals th,.totals td{border-top:2px solid #111}
.cost tr.sec th{background:#fff7ed;font-weight:800}
.sums{margin-top:3mm;width:60%;margin-left:auto}
.sums th{text-align:left;width:45%}
.sums tr.quoted th,.sums tr.quoted td{border-top:2px solid #111;font-size:14px;font-weight:900;color:#c2410c}
.foot{position:absolute;left:11mm;right:11mm;bottom:9mm;display:flex;align-items:center;gap:18px;font-size:9px;color:#4b5563}
.foot b{color:#111}
.foot .serial{margin-left:auto;border:1px solid #9ca3af;padding:4px 14px;text-align:center;color:#111}
.pageno{position:absolute;bottom:4mm;left:0;right:0;text-align:center;font-size:9px;color:#6b7280}
@media print{body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;page-break-after:always}}
</style></head><body>
<div class="toolbar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>
${quotePage}
${itemPages}
${costPages}
</body></html>`;
}
