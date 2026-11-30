import { stateName } from '@/lib/states';
import type { Sheet } from './excel';
import { gstr1, gstr3b, type InvoiceRow, type PurchaseRow, type Totals } from './gstr';

export type ReportData = {
  invoices: InvoiceRow[];
  purchases: (PurchaseRow & { date: string; party_name: string; party_gstin: string | null; supplier_bill_no: string | null; total_paise: number })[];
  expenses: { date: string; category: string; mode: string; amount_paise: number; note: string | null }[];
  stock: { name: string; kind: string; unit: string; qty: number; purchase_rate_paise: number }[];
};

export const REPORTS = ['sales', 'purchases', 'gstr1', 'gstr3b', 'stock', 'expenses', 'all'] as const;
export type Report = (typeof REPORTS)[number];

const rs = (p: number) => Math.round(Number(p)) / 100;
const fmtDate = (d: string) => d.split('-').reverse().join('-');
const taxCols = (t: { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number }) => ({
  Taxable: rs(t.taxable_paise), CGST: rs(t.cgst_paise), SGST: rs(t.sgst_paise), IGST: rs(t.igst_paise),
});
const totalsRow = (section: string, t: Totals) => ({ Section: section, 'Taxable value': rs(t.taxable), IGST: rs(t.igst), CGST: rs(t.cgst), SGST: rs(t.sgst) });

export function reportSheets(report: Report, d: ReportData): Sheet[] {
  switch (report) {
    case 'sales':
      return [{ name: 'sales', rows: d.invoices.map((i) => ({
        Date: fmtDate(i.date), 'Invoice No': i.doc_no, Party: i.party_name, GSTIN: i.party_gstin ?? '',
        'Place of supply': `${i.place_of_supply}-${stateName(i.place_of_supply)}`, ...taxCols(i), Total: rs(i.total_paise),
        Status: i.status === 'cancelled' ? 'CANCELLED' : '',
      })) }];
    case 'purchases':
      return [{ name: 'purchases', rows: d.purchases.filter((p) => !p.deleted).map((p) => ({
        Date: fmtDate(p.date), Supplier: p.party_name, GSTIN: p.party_gstin ?? '', 'Bill No': p.supplier_bill_no ?? '', ...taxCols(p), Total: rs(p.total_paise),
      })) }];
    case 'gstr1': {
      const g = gstr1(d.invoices);
      return [{ name: 'b2b', rows: g.b2b }, { name: 'b2cl', rows: g.b2cl }, { name: 'b2cs', rows: g.b2cs }, { name: 'hsn', rows: g.hsn }];
    }
    case 'gstr3b': {
      const g = gstr3b(d.invoices, d.purchases);
      return [{ name: 'gstr3b', rows: [totalsRow('3.1(a) Outward taxable supplies', g.outward), totalsRow('4(A) Eligible ITC', g.itc), totalsRow('Net tax (output − ITC)', g.net)] }];
    }
    case 'stock':
      return [{ name: 'stock', rows: d.stock.map((s) => ({
        Item: s.name, Type: s.kind === 'product' ? 'Product' : 'Component', Unit: s.unit, Stock: Number(s.qty),
        'Purchase rate': rs(s.purchase_rate_paise), 'Value at purchase rate': rs(Math.max(0, Number(s.qty)) * Number(s.purchase_rate_paise)),
      })) }];
    case 'expenses':
      return [{ name: 'expenses', rows: d.expenses.map((e) => ({ Date: fmtDate(e.date), Category: e.category, Mode: e.mode, Amount: rs(e.amount_paise), Note: e.note ?? '' })) }];
    case 'all':
      return REPORTS.filter((r) => r !== 'all').flatMap((r) => reportSheets(r, d));
  }
}
