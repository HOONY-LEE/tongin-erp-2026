import type { TFunction } from 'i18next';
import { CHARGE_KEYS, DEPOSIT_KEYS, type LedgerCategory, type StatementDoc } from '@tongin/shared';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const won = (v: number) => (v || 0).toLocaleString('ko-KR');
const day = (d: string | null) => (d ? d.replace(/-/g, '/') : '');
/** 칸 이름을 글자 사이를 벌려 양쪽 맞춤 — 옛 정산서와 같은 모양 */
const spread = (s: string) =>
  /^[\uac00-\ud7a3→]+$/.test(s)
    ? `<span class="spread">${[...s].map((c) => `<i>${esc(c)}</i>`).join('')}</span>`
    : esc(s);

const CSS = `
*{box-sizing:border-box}
html{background:#fff}
body{margin:0;padding:28px 26px;color:#111;background:#fff;font:12px/1.45 'Malgun Gothic','Apple SD Gothic Neo',Pretendard,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{margin:0 0 4px;text-align:center;font-size:21px;font-weight:700;letter-spacing:.02em}
.period{margin:0 0 22px;text-align:center;color:#444}
.boxes{display:grid;grid-template-columns:1fr 1fr;gap:60px;padding:0 60px}
.boxes h2{margin:0 0 2px;font-size:12.5px;font-weight:700}
.box{width:100%;border-collapse:collapse}
.box td{padding:2px 6px}
.box .k{width:52%;padding-left:22px;padding-right:26px}
.box .v{background:#f0efa6;text-align:right;font-variant-numeric:tabular-nums}
.box .total td{border-top:1px solid #111}
.spread{display:flex;justify-content:space-between}.spread i{font-style:normal}
.vat{margin:4px 0 0;padding-right:60px;text-align:right;color:#a01818}
.eq{display:grid;grid-template-columns:1fr 26px 1fr 26px 1fr 26px 1fr;margin:20px 50px 0;align-items:end;text-align:center}
.eq b{display:block;margin-bottom:2px}
.eq div{border:1px dotted #555;padding:3px 6px;text-align:right;font-variant-numeric:tabular-nums}
.eq span{padding-bottom:4px}
h3{margin:18px 0 3px;font-size:12.5px;font-weight:600}
table.grid{width:100%;border-collapse:collapse}
.grid th,.grid td{border:1px solid #333;padding:3px 6px}
.grid th{background:#b9c2cf;font-weight:600;text-align:center}
.grid th,.grid td.c{white-space:nowrap}
.grid td.c{text-align:center}.grid td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.grid tr{break-inside:avoid}
.grid thead{display:table-header-group}
.hist{max-width:80%}
.hist td{text-align:right;font-variant-numeric:tabular-nums}
hr{margin:14px 0 0;border:0;border-top:2px dashed #333}
.memo{margin-top:16px;white-space:pre-wrap}
.no{margin-top:14px;text-align:right;color:#666;font-size:11px}
@page{size:A4;margin:12mm}
@media print{body{padding:0;font-size:10.5px}h1{font-size:19px}.grid th,.grid td{padding:2.5px 4px}.boxes{padding:0 36px;gap:44px}.vat{padding-right:36px}.eq{margin-left:28px;margin-right:28px}}
`;

/** 정산서 제목 — '2026년도 12월 VIP점(대표자) 정산서' */
export const statementTitle = (d: StatementDoc, t: TFunction) =>
  t('stmt.docTitle', {
    v0: d.month.slice(0, 4),
    v1: d.month.slice(5),
    v2: d.ownerName ? `${d.orgUnitName}(${d.ownerName})` : d.orgUnitName,
  });

type ColKey =
  | 'colNo'
  | 'workDate'
  | 'kind'
  | 'customer'
  | 'moveSales'
  | 'optionSales'
  | 'moveFee'
  | 'optionFee'
  | 'deposit'
  | 'workCost'
  | 'note'
  | 'visitDate'
  | 'customerName'
  | 'fee'
  | 'vat'
  | 'sum'
  | 'address'
  | 'entryDate'
  | 'entryCategory'
  | 'entryAmount';

/** 정산서 한 장의 HTML — 화면 미리 보기와 인쇄가 같은 문서를 쓴다(코인잔액은 넣지 않는다) */
export function statementHtml(d: StatementDoc, t: TFunction): string {
  const f = d.form;
  const rows = <K extends LedgerCategory>(
    keys: readonly K[],
    values: Record<K, number>,
    pad: number,
  ) =>
    keys
      .map(
        (k) =>
          `<tr><td class="k">${spread(t(`stmt.cat.${k}`))}</td><td class="v">${won(values[k] ?? 0)}</td></tr>`,
      )
      .join('') + '<tr><td class="k">&nbsp;</td><td class="v">&nbsp;</td></tr>'.repeat(pad);
  const work = d.lines.filter((l) => l.kind !== 'TOSS_FEE');
  const toss = d.lines.filter((l) => l.kind === 'TOSS_FEE');
  const sum = <T>(ls: T[], g: (l: T) => number) => ls.reduce((s, l) => s + g(l), 0);
  const vat = (v: number) => Math.round(v * 0.1);
  const n = (v: number) => `<td class="n">${won(v)}</td>`;
  const th = (keys: ColKey[]) =>
    `<thead><tr>${keys.map((k) => `<th>${esc(t(`stmt.${k}`))}</th>`).join('')}</tr></thead>`;

  const workTable = work.length
    ? `<h3>${esc(t('stmt.workTitle'))}</h3><table class="grid">${th([
        'colNo',
        'workDate',
        'kind',
        'customer',
        'moveSales',
        'optionSales',
        'moveFee',
        'optionFee',
        'deposit',
        'workCost',
        'note',
      ])}<tbody>${work
        .map(
          (l, i) =>
            `<tr><td class="c">${i + 1}</td><td class="c">${day(l.date)}</td><td class="c">${esc(
              t(`stmt.div.${l.div ?? 'GENERAL'}`),
            )}</td><td class="c">${esc(l.customerName)}</td>${n(l.base ?? 0)}${n(l.optionBase)}${n(
              l.fee,
            )}${n(0)}${n(l.deposit)}${n(l.workCost)}<td>${esc(l.note)}</td></tr>`,
        )
        .join('')}<tr><td></td><td class="c" colspan="3">${esc(t('stmt.sum'))}</td>${n(
        sum(work, (l) => l.base ?? 0),
      )}${n(sum(work, (l) => l.optionBase))}${n(sum(work, (l) => l.fee))}${n(0)}${n(
        sum(work, (l) => l.deposit),
      )}${n(sum(work, (l) => l.workCost))}<td></td></tr></tbody></table>`
    : '';
  const tossTable = toss.length
    ? `<h3>${esc(t('stmt.tossTitle'))}</h3><table class="grid">${th([
        'colNo',
        'visitDate',
        'kind',
        'customerName',
        'fee',
        'vat',
        'sum',
        'address',
      ])}<tbody>${toss
        .map(
          (l, i) =>
            `<tr><td class="c">${i + 1}</td><td class="c">${day(l.date)}</td><td class="c">${esc(
              t('stmt.tossKind'),
            )}</td><td class="c">${esc(l.customerName)}</td>${n(l.fee)}${n(vat(l.fee))}${n(
              l.fee + vat(l.fee),
            )}<td>${esc(l.address)}</td></tr>`,
        )
        .join('')}<tr><td></td><td class="c" colspan="3">${esc(t('stmt.sum'))}</td>${n(
        sum(toss, (l) => l.fee),
      )}${n(sum(toss, (l) => vat(l.fee)))}${n(
        sum(toss, (l) => l.fee + vat(l.fee)),
      )}<td></td></tr></tbody></table>`
    : '';
  const entryTable = d.entries.length
    ? `<h3>${esc(t('stmt.entryTitle'))}</h3><table class="grid">${th([
        'colNo',
        'entryDate',
        'entryCategory',
        'entryAmount',
        'note',
      ])}<tbody>${d.entries
        .map(
          (e, i) =>
            `<tr><td class="c">${i + 1}</td><td class="c">${day(e.date)}</td><td class="c">${esc(
              t(`stmt.cat.${e.category}`),
            )}</td>${n(e.amount)}<td>${esc(e.memo)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  const totalRow = (v: number) =>
    `<tr class="total"><td class="k">${spread(t('stmt.sum'))}</td><td class="v">${won(v)}</td></tr>`;
  const cell = (label: string, v: number) =>
    `<label><b>${esc(label)}</b><div>${won(v)}</div></label>`;

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(
    statementTitle(d, t),
  )}</title><style>${CSS}</style></head><body>
<h1>${esc(statementTitle(d, t))}</h1>
<p class="period">${esc(t('stmt.period', { v0: day(d.from), v1: day(d.until) }))}</p>
<div class="boxes">
<section><h2>${esc(t('stmt.charges'))}</h2><table class="box">${rows(CHARGE_KEYS, f.charges, 0)}${totalRow(
    f.chargeTotal,
  )}</table></section>
<section><h2>${esc(t('stmt.deposits'))}</h2><table class="box">${rows(
    DEPOSIT_KEYS,
    f.deposits,
    CHARGE_KEYS.length - DEPOSIT_KEYS.length,
  )}${totalRow(f.depositTotal)}</table></section>
</div>
<p class="vat">${esc(t('stmt.vatNote'))}</p>
<div class="eq">${cell(t('stmt.prevBalance'), f.prevBalance)}<span>+</span>${cell(
    t('stmt.charges'),
    f.chargeTotal,
  )}<span>-</span>${cell(t('stmt.deposits'), f.depositTotal)}<span>=</span>${cell(
    t('stmt.closing'),
    f.closing,
  )}</div>
<h3>${esc(t('stmt.history'))}</h3>
<table class="grid hist"><thead><tr>${f.history
    .map((h) => `<th>${esc(t('stmt.historyOf', { v0: h.month.slice(5) }))}</th>`)
    .join('')}</tr></thead><tbody><tr>${f.history
    .map((h) => `<td>${h.balance == null ? '-' : won(h.balance)}</td>`)
    .join('')}</tr></tbody></table>
<hr>
${workTable}${tossTable}${entryTable}
${d.memo ? `<div class="memo">${esc(d.memo)}</div>` : ''}
${d.statementNo && !d.legacy ? `<div class="no">${esc(d.statementNo)}</div>` : ''}
</body></html>`;
}
