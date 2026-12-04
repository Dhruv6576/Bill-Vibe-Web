import { describe, expect, test } from 'vitest';
import { buildDocPayload, docInputSchema } from './document';
import { calcDocument } from './gst';
import { parse } from './schemas';

const ITEM = '9b0f6a8e-2c1d-4c55-9a51-6f4f0a1b2c3d';
const raw = {
  id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b',
  date: '2026-11-30',
  party_id: '2d7a8b3f-4c5e-4f6a-9b0c-1d2e3f4a5b6c',
  place_of_supply: '24',
  freight: '100',
  packing: '',
  bill_discount: '',
  notes: '',
  lines: [{ item_id: ITEM, description: 'SMPS 12V 2A', hsn: '8504', qty: '10', unit: 'pcs', rate: '250', discount_pct: '0', gst_rate: '18' }],
};

describe('buildDocPayload', () => {
  test('same state gives CGST + SGST, totals match calcDocument', () => {
    const { header, lines } = buildDocPayload(parse(docInputSchema, raw), '24');
    const expected = calcDocument({
      lines: [{ qty: 10, ratePaise: 25000, discountPct: 0, gstRate: 18 }],
      freightPaise: 10000, packingPaise: 0, billDiscountPaise: 0, interState: false,
    });
    expect(header).toMatchObject({
      inter_state: false, cgst_paise: expected.cgst, sgst_paise: expected.sgst, igst_paise: 0,
      taxable_paise: expected.taxablePaise, total_paise: expected.totalPaise, round_off_paise: expected.roundOffPaise, freight_paise: 10000,
    });
    expect(lines[0]).toMatchObject({ item_id: ITEM, qty: 10, rate_paise: 25000, taxable_paise: 250000, cgst_paise: 22500, sgst_paise: 22500 });
  });

  test('different state gives IGST', () => {
    const { header } = buildDocPayload(parse(docInputSchema, { ...raw, place_of_supply: '27' }), '24');
    expect(header).toMatchObject({ inter_state: true, cgst_paise: 0, sgst_paise: 0, igst_paise: 46800 });
  });

  test('header taxable equals lines + charges (the database checks this)', () => {
    const { header, lines } = buildDocPayload(parse(docInputSchema, { ...raw, packing: '50' }), '24');
    expect(header.taxable_paise).toBe(lines.reduce((s, l) => s + l.taxable_paise, 0) + header.freight_paise + header.packing_paise);
  });

  test('totals sent by the client are ignored', () => {
    const { header } = buildDocPayload(parse(docInputSchema, { ...raw, total_paise: 1, cgst_paise: 1 }), '24');
    expect(header.total_paise).toBe(306800);
  });

  test('itc flag is carried per line (purchases)', () => {
    const input = parse(docInputSchema, { ...raw, lines: [{ ...raw.lines[0], itc_eligible: false }] });
    expect(buildDocPayload(input, '24').lines[0].itc_eligible).toBe(false);
  });

  test('validation: at least one line, positive qty', () => {
    expect(() => parse(docInputSchema, { ...raw, lines: [] })).toThrow('Add at least one item');
    expect(() => parse(docInputSchema, { ...raw, lines: [{ ...raw.lines[0], qty: '0' }] })).toThrow('Quantity must be more than 0');
    expect(() => parse(docInputSchema, { ...raw, party_id: '' })).toThrow('Choose a party');
  });

  test('bill discount larger than goods is rejected', () => {
    expect(() => buildDocPayload(parse(docInputSchema, { ...raw, bill_discount: '99999' }), '24')).toThrow(/Bill discount/);
  });
});

import { taxByRate } from './document';

describe('taxByRate', () => {
  test('groups lines by rate; freight joins the highest rate; sums equal the header', () => {
    const input = parse(docInputSchema, {
      ...raw,
      lines: [raw.lines[0], { ...raw.lines[0], gst_rate: '5', rate: '100' }],
    });
    const { header, lines } = buildDocPayload(input, '24');
    const rows = taxByRate(header, lines);
    expect(rows.map((r) => r.rate)).toEqual([5, 18]);
    expect(rows[1].taxable).toBe(250000 + 10000);
    const sum = (k: 'taxable' | 'cgst' | 'sgst' | 'igst') => rows.reduce((s, r) => s + r[k], 0);
    expect([sum('taxable'), sum('cgst'), sum('sgst'), sum('igst')]).toEqual([header.taxable_paise, header.cgst_paise, header.sgst_paise, header.igst_paise]);
  });
});

describe('shops, prices on print, parcels', () => {
  test('the shop without GSTIN bills every line at 0% and carries its shop id', () => {
    const { header, lines } = buildDocPayload(parse(docInputSchema, { ...raw, shop_id: '2' }), '24', true);
    expect(header).toMatchObject({ shop_id: 2, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, total_paise: 260000 });
    expect(lines[0].gst_rate).toBe(0);
  });

  test('defaults: shop 1, prices shown, no parcels', () => {
    expect(buildDocPayload(parse(docInputSchema, raw), '24').header).toMatchObject({ shop_id: 1, show_amounts: true, show_bank: true, parcels: null });
  });

  test('parcels must hold every piece', () => {
    const two = [[{ line: 1, qty: 6 }], [{ line: 1, qty: 4 }]];
    expect(buildDocPayload(parse(docInputSchema, { ...raw, parcels: two, show_amounts: false, show_bank: false }), '24').header)
      .toMatchObject({ parcels: two, show_amounts: false, show_bank: false });
    expect(() => parse(docInputSchema, { ...raw, parcels: [[{ line: 1, qty: 6 }]] })).toThrow('Parcels: Item 1: parcels hold 6 of 10');
  });
});
