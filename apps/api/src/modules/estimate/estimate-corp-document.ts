import {
  B2B_COST_SECTIONS,
  b2bSheetTotals,
  formatPhone,
  type B2bCostSection,
} from '@tongin/shared';

/**
 * 기업이전 견적 문서(HTML) — 옛 전자계약시스템 '기업이전 견적서' 미리보기와 같은 묶음.
 *  1쪽 견적서: 수신(고객사)·발신(본사) 카드 · 견적 내용(산출내역서 장마다 한 줄) → 총 견적가 · 상세 작업내역 · 일정·주소·부대조건 · 서명
 *  물품내역서: 물품정보 장마다 한 쪽(요약 숫자 + 공간별 표)
 *  용역비 산출내역서: 산출내역서 장마다 한 쪽(재료비·차량비·노무비·기타 → 합계 … 견적가)
 * 가정이사 계약서(estimate-document.ts)와 같은 짜임·색(강조색 주황 하나, 카드·가는 선, 합계는 진한 묶음).
 * 브라우저 인쇄(PDF 저장)를 전제로 한다.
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
const dash = (v: unknown) => (v == null || v === '' ? '--' : esc(v));

const SECTION_LABEL: Record<B2bCostSection, string> = {
  MATERIAL: '재료비',
  VEHICLE: '차량비',
  LABOR: '노무비',
  ETC: '기타',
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
  /** 종이 계약서로 서명한 계약 */
  paperSigned?: boolean;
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
  handlings: { code: string; name: string; bucket?: string | null }[];
}

// ── 쪽 나누기 — 인쇄 때 표가 다음 장으로 넘어가면 머리글이 없어지므로, 높이를 어림해 미리 쪽을 나눈다(단위 mm) ──
/** 머리글·바닥을 뺀 한 쪽 본문 높이(297 − 위아래 여백 35 − 머리글 24), 조금 남겨 둔다 */
const BODY_H = 233;
const STATS_H = 23; // 물품내역서 첫 쪽 요약 숫자
const COST_INFO_H = 31; // 산출내역서 첫 쪽 품명 카드 + 구역 제목
const SUMS_H = 70; // 산출내역서 마지막 쪽 견적가 산출
const ROOM_OVERHEAD = 21; // 공간 띠 + 표 머리 + 아래 간격
const COST_OVERHEAD = 18;
/** 한 줄 높이 — 칸 너비보다 긴 글은 줄이 늘어난다 */
const rowH = (text: string | null | undefined, perLine: number, base = 7.8) =>
  base + 3.7 * (Math.max(1, Math.ceil([...(text ?? '')].length / perLine)) - 1);

interface Block {
  head: (cont: boolean) => string;
  table: string;
  overhead: number;
  rows: { html: string; h: number }[];
}
/** 묶음(공간·비용 항목)들을 쪽마다 나눈다. 묶음이 쪽을 넘으면 다음 쪽에 '이어서' 머리를 달고 계속, tail은 마지막 쪽에 들어갈 높이 */
function paginate(blocks: Block[], firstCap: number, nextCap: number, tail: number): string[] {
  const pages: string[] = [];
  let cur = '';
  let cap = firstCap;
  let used = 0;
  const newPage = () => {
    pages.push(cur);
    cur = '';
    cap = nextCap;
    used = 0;
  };
  for (const b of blocks) {
    let i = 0;
    let cont = false;
    while (i < b.rows.length) {
      if (used > 0 && used + b.overhead + b.rows[i].h > cap) newPage();
      used += b.overhead;
      let html = '';
      while (i < b.rows.length && (html === '' || used + b.rows[i].h <= cap)) {
        html += b.rows[i].html;
        used += b.rows[i].h;
        i++;
      }
      cur += `<div class="room">${b.head(cont)}<table class="grid">${b.table}<tbody>${html}</tbody></table></div>`;
      cont = true;
      if (i < b.rows.length) newPage();
    }
  }
  if (tail && used > 0 && used + tail > cap) newPage();
  pages.push(cur);
  return pages;
}

export function renderCorpDocument(d: CorpDocInput): string {
  const b = d.basic;
  const serial = d.contractNo ?? d.estimateNo;
  const handling = new Map(d.handlings.map((h) => [h.code, h]));
  const signed = !!d.signedAt;
  const signedDate = signed
    ? d.signedAt!.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    : '';
  const vatText = d.vatMode === 'INCLUDED' ? '부가세 포함' : '부가세 별도';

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

  const wonU = (v: number) => `${won(v)}<span class="won">원</span>`;
  const kv = (k: string, val: string) => `<div class="kv"><dt>${k}</dt><dd>${val}</dd></div>`;
  const header = (title: string, sub: string) =>
    `<header class="head"><div class="brand"><span class="brand-tag">마음까지 통하는 사람들</span><span class="brand-name">통인익스프레스</span></div><div class="title"><h1>${title}</h1><div class="title-meta"><span>문서번호 <b>${esc(serial)}</b></span>${sub}</div></div></header>`;
  let pageNo = 0;
  const footer = () =>
    `<footer class="foot"><div class="foot-l"><b>${COMPANY.web}</b><span>고객센터 ${COMPANY.callCenter}</span><span>본사 ${COMPANY.headOffice}</span><span>${COMPANY.address}</span></div><div class="foot-r">${++pageNo} / __PAGES__</div></footer>`;
  /** 처리 방법 — 운반은 조용히, 경유·폐기처럼 다른 처리만 눈에 띄게 */
  const handlingTag = (code: string) => {
    const h = handling.get(code);
    const name = h?.name ?? code;
    if (!name) return '';
    const cls =
      h?.bucket === 'DISCARD' ? ' t-discard' : h?.bucket === 'TRANSIT' ? ' t-transit' : '';
    return `<span class="tag${cls}">${esc(name)}</span>`;
  };
  const subMeta = `<span>고객사 <b>${dash(b?.clientCompany)}</b></span><span>작업일 <b>${dash(day(b?.workDate1))}</b></span>`;

  // ── 1쪽 견적서 ──
  const contentRows = sheets.length
    ? sheets
        .map(
          (s, i) =>
            `<tr><td class="c-no">${i + 1}</td><td class="c-nm">${dash(s.itemName)}</td><td>${dash(s.workType)}</td><td class="c-memo">${esc(s.workContent)}</td><td class="c-num">${wonU(s.totals.quoted)}</td><td class="c-memo">${esc(s.note)}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="ls-empty-row">산출내역서가 없습니다.</td></tr>';
  const route = (a: { from?: Addr; to?: Addr }, i: number, many: boolean) =>
    `<div class="route">${place(`출발지${many ? ` ${i + 1}` : ''}`, a.from)}<div class="arrow">→</div>${place(`도착지${many ? ` ${i + 1}` : ''}`, a.to)}</div>`;
  const place = (label: string, a?: Addr) =>
    `<div class="place"><div class="place-k">${label}</div><div class="place-a">${a?.addr ? esc(a.addr) : '--'}</div>${a?.addrDetail || a?.zipcode ? `<div class="place-d">${esc(a?.addrDetail ?? '')}${a?.zipcode ? ` (${esc(a.zipcode)})` : ''}</div>` : ''}</div>`;
  const shownAddr = addresses.filter((a) => a.from?.addr || a.to?.addr);
  const details = [b?.workDetail1, b?.workDetail2].filter((x) => x && x.trim());
  const attach = [
    itemSheetNos.length ? `물품내역서 ${itemSheetNos.length}장` : '',
    sheets.length ? `용역비 산출내역서 ${sheets.length}장` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const sigOk =
    !!d.signatureImage && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.signatureImage);

  const quotePage = `<section class="page">
${header('기업이전 견적서', `<span>견적일 <b>${dash(day(b?.quoteDate))}</b></span><span class="badge${signed ? ' ok' : ''}">${signed ? '서명 완료' : '서명 전'}</span>`)}

<div class="sec cols">
<div class="card"><div class="card-k">수신 (고객사)</div><dl>${kv('회사', dash(b?.clientCompany))}${kv('담당자', dash(b?.clientContact))}${kv('전화번호', dash(phone(b?.clientPhone)))}${kv('이메일', dash(b?.clientEmail))}</dl></div>
<div class="card"><div class="card-k">발신</div><dl>${kv('회사', dash(b?.hqCompany))}${kv('담당자', dash(b?.hqContact))}${kv('전화번호', dash(phone(b?.hqPhone)))}${kv('이메일', dash(b?.hqEmail))}</dl></div>
</div>

<div class="sec">
<h2 class="sec-h"><i>01</i>견적 내용</h2>
<div class="subject"><span>제목</span><b>${dash(b?.title)}</b></div>
<table class="grid boxed"><colgroup><col style="width:9mm"><col style="width:38mm"><col style="width:24mm"><col><col style="width:30mm"><col style="width:26mm"></colgroup>
<thead><tr><th class="c-no">No</th><th>품명</th><th>작업구분</th><th>작업내용</th><th class="c-num">금액</th><th>비고</th></tr></thead>
<tbody>${contentRows}</tbody></table>
<div class="total wide"><div class="total-main"><span>총 견적가</span><b>${wonU(total)}</b></div></div>
<div class="vat">${vatText} 금액입니다.${attach ? ` &nbsp;붙임: ${esc(attach)}` : ''}</div>
</div>

<div class="sec">
<h2 class="sec-h"><i>02</i>상세 작업 내역</h2>
${details.length ? `<div class="${details.length > 1 ? 'cols' : ''}">${details.map((x) => `<div class="note">${esc(x)}</div>`).join('')}</div>` : '<div class="note"><span class="empty">상세 작업 내역이 없습니다.</span></div>'}
</div>

<div class="sec">
<h2 class="sec-h"><i>03</i>작업 일정 · 조건</h2>
<div class="dates two"><div class="hot"><span>작업일</span><b>${dash(dayW(b?.workDate1))}</b></div><div><span>작업일 (2차)</span><b>${dash(dayW(b?.workDate2))}</b></div></div>
${shownAddr.map((a, i) => route(a, i, shownAddr.length > 1)).join('')}
<div class="cond"><div class="cond-k">부대조건</div><div class="cond-v">${b?.conditions ? esc(b.conditions) : '<span class="empty">없음</span>'}</div></div>
</div>

<div class="sec">
<h2 class="sec-h"><i>04</i>견적 확인</h2>
<div class="agree">상기와 같이 견적을 제시합니다. <small>We hereby submit Quotation as above.</small></div>
<div class="signs">
<div class="sign" data-sign-area data-sign><div class="sign-k">고객사 확인</div>${sigOk ? `<img src="${d.signatureImage}" alt="서명">` : ''}<div class="sign-n"><b>${esc(signed ? (d.signerName ?? b?.clientContact ?? '') : (b?.clientCompany ?? ''))}</b><span data-sign-text>${signed ? `${d.paperSigned ? '종이 계약서' : '전자서명'} ${signedDate}` : '(서명)'}</span></div></div>
<div class="sign"><div class="sign-k">회사</div><div class="sign-n"><b>${esc(COMPANY.legalName)}</b><span>담당 ${dash(b?.hqContact)}</span></div></div>
</div>
</div>
${footer()}
</section>`;

  // ── 물품내역서: 물품정보 장마다 한 쪽 ──
  const itemHead = `<colgroup><col style="width:10mm"><col style="width:58mm"><col><col style="width:16mm"><col style="width:20mm"><col style="width:22mm"></colgroup><thead><tr><th class="c-no">No</th><th>항목</th><th>분류</th><th class="c-num">수량</th><th class="c-num">CBM</th><th class="c-hd">처리</th></tr></thead>`;
  const itemPages = itemSheetNos
    .map((no, idx) => {
      const spaces = d.spaces.filter((s) => s.sheetNo === no);
      let totalQty = 0;
      let totalCbm = 0;
      let lineCount = 0;
      const blocks: Block[] = spaces.map((s) => {
        const qty = s.items.reduce((a, i) => a + i.qty, 0);
        const vol = s.items.reduce((a, i) => a + n(i.unitCbm) * i.qty, 0);
        totalQty += qty;
        totalCbm += vol;
        lineCount += s.items.length;
        return {
          head: (cont) =>
            `<div class="room-h"><b>${esc(s.name)}${cont ? '<em class="cont">이어서</em>' : ''}</b><span>${qty}개<i>·</i>${cbm(vol)} CBM</span></div>`,
          table: itemHead,
          overhead: ROOM_OVERHEAD,
          rows: s.items.length
            ? s.items.map((i, k) => ({
                html: `<tr><td class="c-no">${k + 1}</td><td class="c-nm">${esc(i.name)}</td><td class="c-memo">${esc(i.category)}</td><td class="c-num">${i.qty}</td><td class="c-num">${cbm(n(i.unitCbm) * i.qty)}</td><td class="c-hd">${handlingTag(i.handling)}</td></tr>`,
                h: rowH(i.name, 19),
              }))
            : [
                {
                  html: '<tr><td colspan="6" class="ls-empty-row">넣은 물품이 없습니다.</td></tr>',
                  h: 11,
                },
              ],
        };
      });
      const title = `물품내역서${itemSheetNos.length > 1 ? ` <small>${idx + 1}</small>` : ''}`;
      const stats = `<div class="stats">
<div class="stat"><span>공간</span><b>${spaces.length}</b><small>곳</small></div>
<div class="stat"><span>품목</span><b>${lineCount}</b><small>줄</small></div>
<div class="stat"><span>물품 수량</span><b>${totalQty.toLocaleString('ko-KR')}</b><small>개</small></div>
<div class="stat main"><span>전체 부피</span><b>${cbm(totalCbm)}</b><small>CBM</small></div>
</div>`;
      return paginate(blocks, BODY_H - STATS_H, BODY_H, 0)
        .map(
          (body, p) => `<section class="page">
${header(p ? `${title}<em class="cont">이어서</em>` : title, subMeta)}
${p ? '' : stats}
${body}
${footer()}
</section>`,
        )
        .join('');
    })
    .join('');

  // ── 용역비 산출내역서: 장마다 한 쪽(넘치면 다음 쪽에 머리글을 다시) ──
  const costHead = `<colgroup><col style="width:9mm"><col style="width:40mm"><col style="width:28mm"><col style="width:20mm"><col style="width:24mm"><col style="width:26mm"><col></colgroup><thead><tr><th class="c-no">No</th><th>항목</th><th>규격</th><th class="c-num">수량</th><th class="c-num">단가</th><th class="c-num">금액</th><th>비고</th></tr></thead>`;
  const costPages = sheets
    .map((s, idx) => {
      const t = s.totals;
      const rate = (r: Num) => `${Math.round(n(r) * 10000) / 100}%`;
      const blocks: Block[] = B2B_COST_SECTIONS.map((sec, si) => {
        const rows = s.rows.filter(
          (r) => r.section === sec && (r.name || n(r.qty) || n(r.unitPrice)),
        );
        return {
          head: (cont) =>
            `<div class="room-h"><b><i class="n">${si + 1}</i>${SECTION_LABEL[sec]}${cont ? '<em class="cont">이어서</em>' : ''}</b><span>${wonU(t.sections[sec])}</span></div>`,
          table: costHead,
          overhead: COST_OVERHEAD,
          rows: rows.length
            ? rows.map((r, k) => ({
                html: `<tr><td class="c-no">${k + 1}</td><td class="c-nm">${esc(r.name)}</td><td class="c-memo">${esc(r.spec)}</td><td class="c-num">${n(r.qty).toLocaleString('ko-KR')}${r.unit ? `<span class="won">${esc(r.unit)}</span>` : ''}</td><td class="c-num">${won(n(r.unitPrice))}</td><td class="c-num b">${won(n(r.qty) * n(r.unitPrice))}</td><td class="c-memo">${esc(r.note)}</td></tr>`,
                h: Math.max(rowH(r.name, 13, 7.2), rowH(r.note, 9, 7.2)),
              }))
            : [{ html: '<tr><td colspan="7" class="ls-empty-row">없음</td></tr>', h: 10 }],
        };
      });
      const title = `용역비 산출내역서${sheets.length > 1 ? ` <small>${idx + 1}</small>` : ''}`;
      const info = `<div class="sec card"><dl class="kv2">${kv('품명', dash(s.itemName))}${kv('작업구분', dash(s.workType))}${kv('작업내용', dash(s.workContent))}${kv('비고', dash(s.note))}</dl></div>
<h2 class="sec-h"><i>01</i>순용역원가</h2>`;
      const sums = `<div class="sec sums-wrap">
<h2 class="sec-h"><i>02</i>견적가 산출</h2>
<table class="price">
<tr><th>순용역원가 합계</th><td></td><td>${wonU(t.subtotal)}</td></tr>
<tr><th>공과잡비</th><td class="rate">${rate(s.overheadRate)}</td><td>${wonU(t.overhead)}</td></tr>
<tr><th>일반관리비</th><td class="rate">${rate(s.adminRate)}</td><td>${wonU(t.admin)}</td></tr>
<tr><th>이윤</th><td class="rate">${rate(s.profitRate)}</td><td>${wonU(t.profit)}</td></tr>
<tr class="strong"><th>총 용역원가</th><td></td><td>${wonU(t.totalServiceCost)}</td></tr>
</table>
<div class="total"><div class="total-main"><span>견적가</span><b>${wonU(t.quoted)}</b></div></div>
<div class="vat">${vatText} 금액입니다.</div>
</div>`;
      const pages = paginate(blocks, BODY_H - COST_INFO_H, BODY_H, SUMS_H);
      return pages
        .map(
          (body, p) => `<section class="page cost">
${header(p ? `${title}<em class="cont">이어서</em>` : title, subMeta)}
${p ? '' : info}
${body}
${p === pages.length - 1 ? sums : ''}
${footer()}
</section>`,
        )
        .join('');
    })
    .join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>기업이전 견적서 ${esc(serial)}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
:root{--ink:#111827;--ink2:#374151;--mute:#6b7280;--faint:#9ca3af;--line:#e5e7eb;--soft:#f8fafc;--brand:#ef7b2b;--brand-soft:#fff4ec}
body{margin:0;background:#e5e7eb;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:var(--ink);font-size:10.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums}
.toolbar{position:sticky;top:0;z-index:2;display:flex;justify-content:center;gap:8px;padding:10px;background:#111827}
.toolbar button{font:inherit;font-size:13px;font-weight:700;padding:8px 18px;border-radius:8px;border:0;cursor:pointer;background:var(--brand);color:#fff}
.page{position:relative;width:210mm;min-height:297mm;margin:16px auto;padding:13mm 14mm 22mm;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.12)}
.page::before{content:'';position:absolute;top:0;left:0;right:0;height:3mm;background:var(--brand)}
.head{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:4mm;margin-bottom:5mm;border-bottom:1px solid var(--ink)}
.brand{display:flex;flex-direction:column;line-height:1.15}
.brand-tag{font-size:8px;color:var(--brand);letter-spacing:.2px}
.brand-name{font-size:20px;font-weight:900;color:var(--brand);letter-spacing:-.5px}
.title{text-align:right}
h1{margin:0;font-size:24px;font-weight:800;letter-spacing:-.8px}
h1 small{font-size:15px;color:var(--mute);font-weight:700}
.title-meta{display:flex;gap:10px;justify-content:flex-end;margin-top:3px;font-size:9.5px;color:var(--mute)}
.title-meta b{color:var(--ink);font-weight:700}
.badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:9px;font-weight:700;background:var(--soft);color:var(--mute);border:1px solid var(--line)}
.badge.ok{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
.sec{margin-bottom:5mm}
.sec-h{display:flex;align-items:baseline;gap:6px;margin:0 0 2.5mm;font-size:11.5px;font-weight:800}
.sec-h i{font-style:normal;color:var(--brand);font-size:10px;font-weight:800}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.card{border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.card-k{font-size:9px;font-weight:700;color:var(--mute);margin-bottom:1.5mm}
dl{margin:0}
.kv{display:flex;gap:8px;padding:1mm 0}
.kv dt{width:18mm;flex:none;color:var(--mute)}
.kv dd{margin:0;font-weight:600;word-break:break-all}
.kv2{display:grid;grid-template-columns:1fr 1fr;column-gap:6mm}
.subject{display:flex;gap:8px;align-items:baseline;margin-bottom:2.5mm;padding:2.5mm 4mm;border-radius:6px;background:var(--soft);border:1px solid var(--line)}
.subject span{font-size:9px;font-weight:700;color:var(--mute)}
.subject b{font-size:12px}
.route{display:grid;grid-template-columns:1fr 8mm 1fr;align-items:stretch;margin-top:3mm}
.arrow{display:grid;place-items:center;color:var(--brand);font-size:16px;font-weight:700}
.place{border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.place-k{font-size:9px;font-weight:700;color:var(--mute)}
.place-a{margin-top:1mm;font-size:11.5px;font-weight:700}
.place-d{color:var(--ink2)}
.dates{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:6px;overflow:hidden}
.dates.two{grid-template-columns:1fr 1fr}
.dates div{padding:2.2mm 4mm;border-left:1px solid var(--line)}
.dates div:first-child{border-left:0}
.dates div>span{display:block;font-size:9px;color:var(--mute)}
.dates b{font-size:11.5px}
.dates .hot{background:var(--brand-soft)}
.dates .hot span{color:var(--brand);font-weight:700}
.cond{display:flex;gap:4mm;margin-top:3mm;padding:3mm 4mm;border:1px solid var(--line);border-radius:6px}
.cond-k{flex:none;width:16mm;font-size:9px;font-weight:700;color:var(--mute)}
.cond-v{white-space:pre-wrap;line-height:1.6}
.note{min-height:14mm;padding:3mm 4mm;border-radius:6px;background:var(--soft);border:1px solid var(--line);white-space:pre-wrap;line-height:1.6}
.empty{color:var(--faint)}
.price{width:100%;border-collapse:collapse}
.price th,.price td{padding:1.8mm 0;border-bottom:1px solid var(--line);font-size:10.5px}
.price th{text-align:left;font-weight:500;color:var(--ink2)}
.price td{text-align:right;font-weight:600}
.price td.rate{color:var(--mute);font-weight:500;width:20mm}
.price tr.strong th,.price tr.strong td{color:var(--ink);font-weight:800;border-bottom:1px solid var(--ink)}
.won{margin-left:2px;font-size:9px;color:var(--mute);font-weight:500}
.total{margin-top:3mm;border-radius:6px;overflow:hidden;border:1px solid var(--ink)}
.total-main{display:flex;justify-content:space-between;align-items:baseline;padding:3mm 4mm;background:var(--ink);color:#fff}
.total-main span{font-size:11px;font-weight:600}
.total-main b{font-size:18px;font-weight:800;letter-spacing:-.3px}
.total-main .won{color:#d1d5db}
.total.wide{margin-left:auto;width:82mm}
.vat{margin-top:1.5mm;text-align:right;font-size:9px;color:var(--mute)}
.sums-wrap{width:96mm;margin-left:auto;margin-top:4mm;break-inside:avoid}
.cost .room{margin-bottom:3mm}
.cost .grid th,.cost .grid td{padding:1.4mm 3mm}
.cost .price th,.cost .price td{padding:1.4mm 0}
.cost .head{margin-bottom:5mm}
.cost .sec{margin-bottom:4mm}
.agree{margin-bottom:3mm;font-size:11px;font-weight:700}
.agree small{margin-left:4px;font-size:9px;font-weight:400;color:var(--mute)}
.signs{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.sign{position:relative;height:26mm;border:1px solid var(--line);border-radius:6px;padding:3mm 4mm}
.sign-k{font-size:9px;font-weight:700;color:var(--mute)}
.sign-n{position:absolute;left:4mm;right:4mm;bottom:3mm;display:flex;justify-content:space-between;align-items:flex-end;padding-top:2mm;border-top:1px dashed var(--line)}
.sign-n b{font-size:11.5px}
.sign-n span{font-size:9px;color:var(--mute)}
.sign img{position:absolute;right:6mm;top:3mm;height:17mm;max-width:50mm;object-fit:contain}
.foot{position:absolute;left:14mm;right:14mm;bottom:9mm;display:flex;justify-content:space-between;align-items:center;padding-top:3mm;border-top:1px solid var(--line);font-size:8.5px;color:var(--mute)}
.foot-l{display:flex;gap:12px}
.foot-l b{color:var(--ink)}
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
.cont{font-style:normal;margin-left:6px;padding:0 6px;border-radius:4px;font-size:9px;font-weight:600;color:var(--mute);background:var(--soft);border:1px solid var(--line);vertical-align:middle}
h1 .cont{font-size:10px}
.room{break-inside:auto}
.room-h b i.n{font-style:normal;color:var(--brand);margin-right:5px;font-size:10px}
.room-h span{font-size:9.5px;color:var(--mute)}
.room-h i{font-style:normal;margin:0 4px;color:var(--faint)}
.grid{width:100%;border-collapse:collapse;border:1px solid var(--line);border-top:0}
.grid.boxed{border-top:1px solid var(--line);border-radius:6px}
.grid th,.grid td{padding:1.8mm 3mm;border-top:1px solid var(--line);font-size:10px;text-align:left}
.grid th{font-size:9px;font-weight:600;color:var(--mute);background:#fff}
.grid .c-no{text-align:center;color:var(--faint)}
.grid td.c-nm{font-weight:600}
.grid td.c-memo{color:var(--ink2)}
.grid .c-hd{text-align:center}
.grid .c-num{text-align:right;white-space:nowrap}
.grid td.c-num{font-weight:600}
.grid td.b{font-weight:800}
.ls-empty-row{padding:4mm 0!important;text-align:center!important;color:var(--faint)}
.tag{display:inline-block;padding:0 6px;border-radius:4px;font-size:9px;color:var(--mute);background:var(--soft);border:1px solid var(--line)}
.tag.t-discard{color:#b91c1c;background:#fef2f2;border-color:#fecaca}
.tag.t-transit{color:#1d4ed8;background:#eff6ff;border-color:#bfdbfe}
@media print{body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;page-break-after:always}}
</style></head><body>
<div class="toolbar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>
${quotePage}
${itemPages}
${costPages}
</body></html>`.replace(/__PAGES__/g, String(pageNo));
}
