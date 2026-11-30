import { describe, expect, test } from 'vitest';
import { classifySale, gstr1, gstr3b, type InvoiceRow, type PurchaseRow } from './gstr';

const line = (o: Partial<InvoiceRow['lines'][number]> = {}) => ({
  hsn: '8504', description: 'SMPS', unit: 'pcs', qty: 10, gst_rate: 18,
  taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, ...o,
});
const inv = (o: Partial<InvoiceRow> = {}): InvoiceRow => ({
  doc_no: 'INV/2026-27/0001', date: '2026-11-30', party_name: 'Shah Traders', party_gstin: '24AAPFU0939F1Z1',
  place_of_supply: '24', inter_state: false, status: 'active', freight_paise: 0, packing_paise: 0,
  taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, total_paise: 118000, lines: [line()], ...o,
});

describe('classifySale', () => {
  test('B2B / B2CL / B2CS', () => {
    expect(classifySale({ partyGstin: '24AAPFU0939F1Z1', interState: true, totalPaise: 1 })).toBe('B2B');
    expect(classifySale({ partyGstin: null, interState: true, totalPaise: 15000000 })).toBe('B2CL');
    expect(classifySale({ partyGstin: null, interState: true, totalPaise: 9000000 })).toBe('B2CS');
    expect(classifySale({ partyGstin: null, interState: false, totalPaise: 50000000 })).toBe('B2CS');
    expect(classifySale({ partyGstin: null, interState: true, totalPaise: 10000000 })).toBe('B2CS'); // exactly 1 lakh is not "more than"
  });
});

describe('gstr1', () => {
  test('cancelled invoices are excluded', () => {
    const r = gstr1([inv(), inv({ doc_no: 'INV/2026-27/0002', status: 'cancelled' })]);
    expect(r.b2b.map((x) => x['Invoice Number'])).toEqual(['INV/2026-27/0001']);
  });

  test('B2CS is grouped by place of supply and rate', () => {
    const r = gstr1([
      inv({ party_gstin: null }),
      inv({ doc_no: 'X2', party_gstin: null }),
      inv({ doc_no: 'X3', party_gstin: null, place_of_supply: '27', inter_state: true, cgst_paise: 0, sgst_paise: 0, igst_paise: 18000,
        lines: [line({ cgst_paise: 0, sgst_paise: 0, igst_paise: 18000 })] }),
    ]);
    expect(r.b2cs).toEqual([
      { Type: 'OE', 'Place Of Supply': '24-Gujarat', Rate: 18, 'Taxable Value': 2000, 'Cess Amount': 0 },
      { Type: 'OE', 'Place Of Supply': '27-Maharashtra', Rate: 18, 'Taxable Value': 1000, 'Cess Amount': 0 },
    ]);
  });

  test('HSN totals equal line totals; freight shows as its own row', () => {
    const r = gstr1([
      inv({ lines: [line(), line({ hsn: '8534', description: 'PCB', qty: 5, gst_rate: 12, taxable_paise: 50000, cgst_paise: 3000, sgst_paise: 3000 })],
        freight_paise: 10000, taxable_paise: 160000, cgst_paise: 12900, sgst_paise: 12900, total_paise: 185800 }),
      inv({ doc_no: 'X2' }),
    ]);
    const smps = r.hsn.find((h) => h.HSN === '8504')!;
    expect(smps['Total Quantity']).toBe(20);
    expect(smps['Taxable Value']).toBe(2000);
    const sum = r.hsn.reduce((s, h) => s + h['Taxable Value'] * 100, 0);
    expect(Math.round(sum)).toBe(160000 + 100000);
    expect(r.hsn.some((h) => h.Description === 'Freight & packing')).toBe(true);
  });
});

describe('gstr3b', () => {
  test('only eligible ITC lines of non-deleted purchases count', () => {
    const p = (o: Partial<PurchaseRow> = {}): PurchaseRow => ({
      deleted: false, cgst_paise: 900, sgst_paise: 900, igst_paise: 0, taxable_paise: 10000,
      lines: [{ itc_eligible: true, cgst_paise: 900, sgst_paise: 900, igst_paise: 0 }], ...o,
    });
    const r = gstr3b([inv()], [
      p(),
      p({ lines: [{ itc_eligible: false, cgst_paise: 900, sgst_paise: 900, igst_paise: 0 }] }),
      p({ deleted: true }),
    ]);
    expect(r.outward).toEqual({ taxable: 100000, cgst: 9000, sgst: 9000, igst: 0 });
    expect(r.itc).toEqual({ taxable: 10000, cgst: 900, sgst: 900, igst: 0 });
    expect(r.net).toEqual({ taxable: 90000, cgst: 8100, sgst: 8100, igst: 0 });
  });
});
