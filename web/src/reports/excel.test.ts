import ExcelJS from 'exceljs';
import { expect, test } from 'vitest';
import { buildWorkbook } from './excel';

test('one sheet per entry, header row from object keys, empty sheet says so', async () => {
  const buf = await buildWorkbook([
    { name: 'b2b', rows: [{ 'Invoice Number': 'INV/1', Rate: 18 }, { 'Invoice Number': 'INV/2', Rate: 12 }] },
    { name: 'b2cl', rows: [] },
  ]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  expect(wb.worksheets.map((w) => w.name)).toEqual(['b2b', 'b2cl']);
  expect(wb.getWorksheet('b2b')!.getRow(1).values).toEqual([undefined, 'Invoice Number', 'Rate']);
  expect(wb.getWorksheet('b2b')!.getRow(3).values).toEqual([undefined, 'INV/2', 12]);
  expect(wb.getWorksheet('b2cl')!.getRow(1).values).toEqual([undefined, 'No data for this period']);
});

import { fullExportSheets } from './excel';

test('full export: one sheet per table, objects stored as JSON text', () => {
  const sheets = fullExportSheets({ party: [{ id: '1', name: 'A' }], audit_log: [{ id: 1, old: { name: 'x' }, new: null }] });
  expect(sheets.map((s) => s.name)).toEqual(['party', 'audit_log']);
  expect(sheets[1].rows[0]).toEqual({ id: 1, old: '{"name":"x"}', new: null });
});
