import ExcelJS from 'exceljs';

export type ExportFormat = 'csv' | 'xlsx';
export type ExportCell = string | number | boolean | null;
export const EXPORT_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** CSV 한 칸 — 수식으로 읽힐 값(=,+,@)은 앞에 '를 붙인다 */
export const csvCell = (v: string) => {
  const s = /^[=+@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** 표 하나를 파일로(수천 줄까지) */
export async function tableFile(
  format: ExportFormat,
  headers: string[],
  rows: ExportCell[][],
): Promise<Buffer> {
  if (format === 'csv') {
    const text = [headers, ...rows]
      .map((r) => r.map((v) => csvCell(String(v ?? ''))).join(','))
      .join('\r\n');
    // 맨 앞 BOM — 없으면 한국어 엑셀이 한글을 깨뜨린다
    return Buffer.from(`\uFEFF${text}`, 'utf8');
  }
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Sheet1', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRow(headers).font = { bold: true };
  sheet.addRows(rows);
  headers.forEach((h, i) => {
    const longest = rows.slice(0, 200).reduce((n, r) => {
      const s = String(r[i] ?? '');
      return Math.max(
        n,
        [...s].reduce((w, c) => w + (c.charCodeAt(0) < 128 ? 1 : 2), 0),
      );
    }, h.length * 2);
    sheet.getColumn(i + 1).width = Math.min(60, longest + 2);
  });
  return Buffer.from(await book.xlsx.writeBuffer());
}
