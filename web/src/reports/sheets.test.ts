import { expect, test } from 'vitest';
import type { InvoiceRow } from './gstr';
import { type ReportData, reportSheets } from './sheets';

const invoice: InvoiceRow = {
  doc_no: 'INV/2026-27/0001', date: '2026-11-30', party_name: 'Shah Traders', party_gstin: null, place_of_supply: '24', inter_state: false,
  status: 'active', freight_paise: 0, packing_paise: 0, taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, total_paise: 118000,
  lines: [{ hsn: '8504', description: 'SMPS', unit: 'pcs', qty: 1, gst_rate: 18, taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0 }],
};
const data: ReportData = {
  invoices: [invoice],
  purchases: [],
  expenses: [{ date: '2026-11-02', category: 'Electricity', mode: 'bank', amount_paise: 150000, note: null }],
  stock: [{ name: 'PCB', kind: 'component', unit: 'pcs', qty: -2, purchase_rate_paise: 1234 }],
};

test('CA pack is only the GST shop invoices: sales register, items and GSTR-1', () => {
  expect(reportSheets('all', data).map((s) => s.name)).toEqual(['sales', 'invoice items', 'b2b', 'b2cl', 'b2cs', 'hsn']);
  const two: ReportData = { ...data, invoices: [invoice, { ...invoice, doc_no: 'HD/2026-27/0001', shop_id: 2 }],
    shops: [{ id: 1, name: 'Shree Hari', gst_registered: true }, { id: 2, name: 'H&D', gst_registered: false }] };
  const [sales, items] = reportSheets('all', two);
  expect(sales.rows.map((r) => r['Invoice No'])).toEqual(['INV/2026-27/0001']);
  expect(items.rows).toHaveLength(1);
});

test('amounts are rupees; dates are DD-MM-YYYY; negative stock is valued at 0', () => {
  const [sales] = reportSheets('sales', data);
  expect(sales.rows[0]).toMatchObject({ Date: '30-11-2026', Taxable: 1000, CGST: 90, Total: 1180, 'Place of supply': '24-Gujarat' });
  const [g3b] = reportSheets('gstr3b', data);
  expect(g3b.rows[2]).toMatchObject({ 'Taxable value': 1000, CGST: 90, SGST: 90 });
  const [stock] = reportSheets('stock', data);
  expect(stock.rows[0]).toMatchObject({ Stock: -2, 'Value at purchase rate': 0 });
});

test('the shop without GSTIN is in the sales register but not in GST returns', () => {
  const shops = [{ id: 1, name: 'Shree Hari Electronic', gst_registered: true }, { id: 2, name: 'H&D SMPS', gst_registered: false }];
  const hd = { ...invoice, shop_id: 2, doc_no: 'HD/2026-27/0001', cgst_paise: 0, sgst_paise: 0, total_paise: 100000 };
  const two = { ...data, invoices: [{ ...invoice, shop_id: 1 }, hd], shops };
  expect(reportSheets('sales', two)[0].rows.map((r) => [r.Shop, r['Invoice No']])).toEqual([['Shree Hari Electronic', 'INV/2026-27/0001'], ['H&D SMPS', 'HD/2026-27/0001']]);
  expect(reportSheets('gstr3b', two)[0].rows[0]).toMatchObject({ 'Taxable value': 1000 });
  expect(reportSheets('gstr1', two).find((s) => s.name === 'b2cs')!.rows).toHaveLength(1);
});
