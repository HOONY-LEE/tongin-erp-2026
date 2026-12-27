import { formatPhone } from '@tongin/shared';
import { COMPANY } from './estimate-document';

/**
 * 옛 계약서 — 옛 CS에서 옮겨 온 계약을 남아 있는 자료(고객·주소·품목·금액)로 다시 그린 문서.
 * 원본 파일과 서명은 우리에게 없으므로 서명·동의가 있었던 것처럼 보이면 안 된다:
 * '옛 자료로 다시 만든 문서'라고 밝히고, 서명 칸 대신 옛 CS에 적힌 상태만 적는다.
 */

/** 접수 attributes.legacy.contracts[옛 계약번호] — 옮길 때 넣어 둔 계약 내용 */
export interface LegacyContractInfo {
  /** 옛 CS 담당자 이름 */
  staff?: string | null;
  /** 옛 CS 승인 상태 — Y 승인 · N 미승인 · C 취소 */
  proc?: string | null;
  /** 전자계약 표에 등록된 날(YYYY-MM-DD) */
  elect?: string | null;
  /** 계약금·잔금 예정일 */
  depositDay?: string | null;
  balanceDay?: string | null;
  /** 옛 계약에 적힌 글(요청·유의·계약 내용) — 직원끼리 남긴 말이 많아 인쇄에서는 뺀다 */
  notes?: string[];
  lines?: { name: string; qty: number; price: number; amount: number }[];
}

export interface LegacyDocInput {
  contractNo: string;
  legacyNo: string;
  contractDate: string | null;
  customerName: string | null;
  customerPhone: string | null;
  orgUnitName: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  receivedDate: string | null;
  consultDate: string | null;
  workDate: string | null;
  totalAmount: number;
  depositAmount: number;
  balanceAmount: number;
  info: LegacyContractInfo;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;',
  );
const dash = (v: unknown) => (v == null || v === '' ? '--' : esc(v));
const won = (v: number) => `${v.toLocaleString('ko-KR')}<span class="won">원</span>`;
const PROC: Record<string, string> = { Y: '승인', N: '미승인', C: '취소' };

/** 옛 계약서 모양 — 카드형(새 계약서 양식과 일부러 다르다) */
const DOC_CSS = `@page{size:A4;margin:0}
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
/* 일정 — 네 칸, 이사일 강조 */
.dates{display:grid;grid-template-columns:repeat(4,1fr);margin-top:3mm;border:1px solid var(--line);border-radius:6px;overflow:hidden}
.dates div{padding:2.2mm 4mm;border-left:1px solid var(--line)}
.dates div:first-child{border-left:0}
.dates div>span{display:block;font-size:9px;color:var(--mute)}
.dates b{font-size:11.5px}
.dates .hot{background:var(--brand-soft)}
.dates .hot span{color:var(--brand);font-weight:700}
.note{min-height:26mm;padding:3mm 4mm;border-radius:6px;background:var(--soft);border:1px solid var(--line);white-space:pre-wrap;line-height:1.6}
.empty{color:var(--faint)}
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
.legal{margin:2mm 0 0;font-size:8.5px;color:var(--mute);line-height:1.5}
.foot{position:absolute;left:14mm;right:14mm;bottom:9mm;display:flex;justify-content:space-between;align-items:center;padding-top:3mm;border-top:1px solid var(--line);font-size:8.5px;color:var(--mute)}
.foot-l{display:flex;gap:12px}
.foot-l b{color:var(--ink)}
.grid{width:100%;border-collapse:collapse;border:1px solid var(--line);border-top:0}
.grid th,.grid td{padding:1.8mm 3mm;border-top:1px solid var(--line);font-size:10px;text-align:left}
.grid th{font-size:9px;font-weight:600;color:var(--mute);background:#fff}
.grid .c-no{text-align:center;color:var(--faint)}
.grid td.c-nm{font-weight:600}
.grid .c-num{text-align:right}
.grid td.c-num{font-weight:700}
@media print{body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;page-break-after:always}}
`;

export function renderLegacyContractDocument(d: LegacyDocInput): string {
  const lines = d.info.lines ?? [];
  const sum = lines.reduce((s, l) => s + l.amount, 0);
  const differs = lines.length > 0 && Math.abs(sum - d.totalAmount) >= 1;
  const kv = (k: string, v: string) => `<div class="kv"><dt>${k}</dt><dd>${v}</dd></div>`;
  const place = (k: string, a: string | null, dt: string | null) =>
    `<div class="place"><div class="place-k">${k}</div><div class="place-a">${dash(a)}</div>${dt ? `<div class="place-d">${esc(dt)}</div>` : ''}</div>`;
  const day = (k: string, v: string | null, hot = false) =>
    `<div${hot ? ' class="hot"' : ''}><span>${k}</span><b>${dash(v)}</b></div>`;
  const rows = lines
    .map(
      (l, i) =>
        `<tr><td class="c-no">${i + 1}</td><td class="c-nm">${esc(l.name)}</td><td class="c-num">${l.qty.toLocaleString('ko-KR')}</td><td class="c-num">${Math.round(l.price).toLocaleString('ko-KR')}</td><td class="c-num">${l.amount.toLocaleString('ko-KR')}</td></tr>`,
    )
    .join('');
  const notes = (d.info.notes ?? []).filter(Boolean);

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>옛 계약서 ${esc(d.legacyNo)}</title><style>${DOC_CSS}
.old{display:flex;gap:8px;align-items:center;margin:-2mm 0 5mm;padding:2.5mm 4mm;border-radius:6px;background:var(--brand-soft);color:var(--ink2);font-size:10px}
.old b{color:var(--brand);white-space:nowrap}
.items{border-top:1px solid var(--line);border-radius:6px}
.items tr{break-inside:avoid}
.legacy-total{margin-left:auto;width:92mm;break-inside:avoid}
.state{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);border-radius:6px}
.state div{padding:2.5mm 4mm}
.state div+div{border-left:1px solid var(--line)}
.state span{display:block;font-size:9px;color:var(--mute)}
.memo .sec-h small{color:var(--brand)}
@media print{.memo{display:none}.page{page-break-after:auto}}
</style></head><body>
<div class="toolbar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>
<section class="page">
<header class="head"><div class="brand"><span class="brand-tag">마음까지 통하는 사람들</span><span class="brand-name">통인익스프레스</span></div><div class="title"><h1>이사 계약서</h1><div class="title-meta"><span>옛 계약번호 <b>${esc(d.legacyNo)}</b></span><span>새 번호 <b>${esc(d.contractNo)}</b></span></div></div></header>
<div class="old"><b>옛 자료로 다시 만든 문서</b><span>예전 고객관리 시스템에 남은 자료로 다시 그린 것으로, 고객이 받은 원본 계약서가 아닙니다.</span></div>

<div class="sec cols">
<div class="card"><div class="card-k">고객</div><dl>${kv('고객명', dash(d.customerName))}${kv('전화번호', dash(d.customerPhone ? formatPhone(d.customerPhone) : null))}</dl></div>
<div class="card"><div class="card-k">담당</div><dl>${kv('담당자', dash(d.info.staff))}${kv('지점', dash(d.orgUnitName))}</dl></div>
</div>

<div class="sec">
<h2 class="sec-h"><i>01</i>이사 정보</h2>
<div class="route">${place('출발지 (이사 전)', d.fromAddr, d.fromAddrDetail)}<div class="arrow">→</div>${place('도착지 (이사 후)', d.toAddr, d.toAddrDetail)}</div>
<div class="dates">${day('접수일', d.receivedDate)}${day('상담일', d.consultDate)}${day('계약일', d.contractDate)}${day('이사일', d.workDate, true)}</div>
</div>

<div class="sec">
<h2 class="sec-h"><i>02</i>계약 내용<small>${lines.length}개 항목</small></h2>
${
  lines.length
    ? `<table class="grid items"><colgroup><col style="width:10mm"><col><col style="width:18mm"><col style="width:32mm"><col style="width:34mm"></colgroup><thead><tr><th class="c-no">No</th><th>항목</th><th class="c-num">수량</th><th class="c-num">단가(원)</th><th class="c-num">금액(원)</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="note empty">옛 자료에 항목이 남아 있지 않습니다.</div>'
}
</div>

<div class="sec legacy-total">
<div class="total">
<div class="total-main"><span>총 계약 금액</span><b>${won(d.totalAmount)}</b></div>
<div class="total-sub"><div><span>계약금${d.info.depositDay ? ` · ${esc(d.info.depositDay)}` : ''}</span><b>${won(d.depositAmount)}</b></div><div class="bal"><span>잔금${d.info.balanceDay ? ` · ${esc(d.info.balanceDay)}` : ''}</span><b>${won(d.balanceAmount)}</b></div></div>
</div>
${differs ? `<div class="vat">항목 합계는 ${sum.toLocaleString('ko-KR')}원입니다. 총액은 옛 자료에 적힌 금액 그대로입니다.</div>` : ''}
</div>


<div class="sec" style="break-inside:avoid">
<h2 class="sec-h"><i>03</i>옛 시스템 기록</h2>
<div class="state"><div><span>계약 상태</span><b>${PROC[d.info.proc ?? ''] ?? '--'}</b></div><div><span>전자계약 등록일</span><b>${d.info.elect ? esc(d.info.elect) : '기록 없음'}</b></div><div><span>고객 서명</span><b>서명 자료 없음</b></div></div>
<p class="legal">※ 서명 이미지와 원본 파일은 옮겨 오지 못했습니다. 고객이 서명했는지는 이 문서로 확인할 수 없습니다.</p>
</div>
${notes.length ? `<div class="sec memo"><h2 class="sec-h">옛 시스템 메모<small>직원용 — 인쇄·PDF에는 나오지 않습니다</small></h2><div class="note">${notes.map(esc).join('\n\n')}</div></div>` : ''}
<footer class="foot"><div class="foot-l"><b>${COMPANY.web}</b><span>고객센터 ${COMPANY.callCenter}</span><span>본사 ${COMPANY.headOffice}</span><span>${COMPANY.address}</span></div></footer>
</section>
</body></html>`;
}
