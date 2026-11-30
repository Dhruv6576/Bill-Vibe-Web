import ExcelJS from 'exceljs';

export type Sheet = { name: string; rows: Record<string, unknown>[] };

/** Plain workbook: one sheet per entry, bold header row taken from the first row's keys. */
export async function buildWorkbook(sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BillVibe';
  for (const { name, rows } of sheets) {
    const ws = wb.addWorksheet(name.slice(0, 31));
    if (rows.length === 0) {
      ws.addRow(['No data for this period']);
      continue;
    }
    const keys = Object.keys(rows[0]);
    ws.columns = keys.map((k) => ({ header: k, key: k, width: Math.max(12, Math.min(40, k.length + 4)) }));
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
