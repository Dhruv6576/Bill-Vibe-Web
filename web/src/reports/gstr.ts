// GST return figures from invoices and purchases (pure functions; amounts in paise unless a column says rupees).
import { taxByRate } from '@/lib/document';
import { stateName } from '@/lib/states';

type Tax = { cgst_paise: number; sgst_paise: number; igst_paise: number };
export type InvoiceRow = Tax & {
  shop_id?: number; doc_no: string; date: string; party_name: string; party_gstin: string | null; place_of_supply: string; inter_state: boolean;
  status: 'active' | 'cancelled'; freight_paise: number; packing_paise: number; taxable_paise: number; total_paise: number;
  lines: (Tax & { hsn: string | null; description: string; unit: string; qty: number; gst_rate: number; taxable_paise: number })[];
};
export type PurchaseRow = Tax & { shop_id?: number; deleted: boolean; taxable_paise: number; lines: (Tax & { itc_eligible: boolean })[] };
export type Totals = { taxable: number; cgst: number; sgst: number; igst: number };

const B2CL_LIMIT_PAISE = 1_00_000 * 100; // inter-state sale to unregistered buyer above Rs 1 lakh
const rs = (p: number) => Math.round(Number(p)) / 100;
const pos = (code: string) => `${code}-${stateName(code)}`;
const fmtDate = (d: string) => d.split('-').reverse().join('-');

export function classifySale(inv: { partyGstin: string | null; interState: boolean; totalPaise: number }): 'B2B' | 'B2CL' | 'B2CS' {
  if (inv.partyGstin) return 'B2B';
  return inv.interState && inv.totalPaise > B2CL_LIMIT_PAISE ? 'B2CL' : 'B2CS';
}

export function gstr1(all: InvoiceRow[]) {
  const invoices = all.filter((i) => i.status === 'active');
  const b2b: Record<string, string | number>[] = [];
  const b2cl: Record<string, string | number>[] = [];
  const b2csMap = new Map<string, { Type: string; 'Place Of Supply': string; Rate: number; 'Taxable Value': number; 'Cess Amount': number }>();
  const hsnMap = new Map<string, { HSN: string; Description: string; UQC: string; 'Total Quantity': number; 'Total Value': number;
    'Taxable Value': number; 'Integrated Tax Amount': number; 'Central Tax Amount': number; 'State/UT Tax Amount': number; 'Cess Amount': number }>();

  for (const inv of invoices) {
    const kind = classifySale({ partyGstin: inv.party_gstin, interState: inv.inter_state, totalPaise: Number(inv.total_paise) });
    for (const r of taxByRate(inv, inv.lines)) {
      const common = { 'Invoice Number': inv.doc_no, 'Invoice date': fmtDate(inv.date), 'Invoice Value': rs(inv.total_paise), 'Place Of Supply': pos(inv.place_of_supply) };
      if (kind === 'B2B') {
        b2b.push({ 'GSTIN/UIN of Recipient': inv.party_gstin!, 'Receiver Name': inv.party_name, ...common, 'Reverse Charge': 'N',
          'Applicable % of Tax Rate': '', 'Invoice Type': 'Regular B2B', 'E-Commerce GSTIN': '', Rate: r.rate, 'Taxable Value': rs(r.taxable), 'Cess Amount': 0 });
      } else if (kind === 'B2CL') {
        b2cl.push({ ...common, 'Applicable % of Tax Rate': '', Rate: r.rate, 'Taxable Value': rs(r.taxable), 'Cess Amount': 0, 'E-Commerce GSTIN': '' });
      } else {
        const key = `${inv.place_of_supply}|${r.rate}`;
        const row = b2csMap.get(key) ?? { Type: 'OE', 'Place Of Supply': pos(inv.place_of_supply), Rate: r.rate, 'Taxable Value': 0, 'Cess Amount': 0 };
        row['Taxable Value'] += r.taxable; // paise while summing
        b2csMap.set(key, row);
      }
    }

    const addHsn = (hsn: string, description: string, unit: string, qty: number, rate: number, t: Tax & { taxable_paise: number }) => {
      const key = `${hsn}|${rate}|${description === 'Freight & packing' ? 'charges' : ''}`;
      const row = hsnMap.get(key) ?? { HSN: hsn, Description: description, UQC: unit.toUpperCase(), 'Total Quantity': 0, 'Total Value': 0,
        'Taxable Value': 0, 'Integrated Tax Amount': 0, 'Central Tax Amount': 0, 'State/UT Tax Amount': 0, 'Cess Amount': 0 };
      row['Total Quantity'] += Number(qty);
      row['Taxable Value'] += Number(t.taxable_paise);
      row['Integrated Tax Amount'] += Number(t.igst_paise);
      row['Central Tax Amount'] += Number(t.cgst_paise);
      row['State/UT Tax Amount'] += Number(t.sgst_paise);
      row['Total Value'] += Number(t.taxable_paise) + Number(t.igst_paise) + Number(t.cgst_paise) + Number(t.sgst_paise);
      hsnMap.set(key, row);
    };
    for (const l of inv.lines) addHsn(l.hsn ?? '', l.description, l.unit, l.qty, l.gst_rate, l);
    const charges = Number(inv.freight_paise) + Number(inv.packing_paise);
    if (charges > 0) {
      const sum = (k: keyof Tax) => inv.lines.reduce((s, l) => s + Number(l[k]), 0);
      addHsn('', 'Freight & packing', 'OTH', 0, 0, {
        taxable_paise: charges,
        cgst_paise: Number(inv.cgst_paise) - sum('cgst_paise'),
        sgst_paise: Number(inv.sgst_paise) - sum('sgst_paise'),
        igst_paise: Number(inv.igst_paise) - sum('igst_paise'),
      });
    }
  }

  const b2cs = [...b2csMap.values()].map((r) => ({ ...r, 'Taxable Value': rs(r['Taxable Value']) }))
    .sort((a, b) => a['Place Of Supply'].localeCompare(b['Place Of Supply']) || a.Rate - b.Rate);
  const hsn = [...hsnMap.values()].map((r) => ({
    ...r, 'Total Quantity': Math.round(r['Total Quantity'] * 1000) / 1000, 'Total Value': rs(r['Total Value']), 'Taxable Value': rs(r['Taxable Value']),
    'Integrated Tax Amount': rs(r['Integrated Tax Amount']), 'Central Tax Amount': rs(r['Central Tax Amount']), 'State/UT Tax Amount': rs(r['State/UT Tax Amount']),
  }));
  return { b2b, b2cl, b2cs, hsn };
}

export function gstr3b(invoices: InvoiceRow[], purchases: PurchaseRow[]): { outward: Totals; itc: Totals; net: Totals } {
  const outward: Totals = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
  for (const i of invoices.filter((x) => x.status === 'active')) {
    outward.taxable += Number(i.taxable_paise);
    outward.cgst += Number(i.cgst_paise);
    outward.sgst += Number(i.sgst_paise);
    outward.igst += Number(i.igst_paise);
  }
  const itc: Totals = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
  for (const p of purchases.filter((x) => !x.deleted)) {
    const eligible = p.lines.filter((l) => l.itc_eligible);
    if (eligible.length === 0) continue;
    itc.taxable += Number(p.taxable_paise);
    // Eligible line tax, plus tax on freight/packing (header tax minus all line tax).
    for (const k of ['cgst', 'sgst', 'igst'] as const) {
      const key = `${k}_paise` as const;
      const allLines = p.lines.reduce((s, l) => s + Number(l[key]), 0);
      itc[k] += eligible.reduce((s, l) => s + Number(l[key]), 0) + (Number(p[key]) - allLines);
    }
  }
  const net: Totals = { taxable: outward.taxable - itc.taxable, cgst: outward.cgst - itc.cgst, sgst: outward.sgst - itc.sgst, igst: outward.igst - itc.igst };
  return { outward, itc, net };
}
