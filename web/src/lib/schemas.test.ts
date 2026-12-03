import { describe, expect, test } from 'vitest';
import { businessSchema, parse } from './schemas';

const business = { name: 'Test Electronics', state_code: '24', invoice_prefix: 'INV', gstin: '' };

describe('businessSchema', () => {
  test('empty GSTIN is accepted and stored as null; empty text becomes null', () => {
    const r = parse(businessSchema, { ...business, city: '  ' });
    expect(r.gstin).toBeNull();
    expect(r.city).toBeNull();
  });

  test('valid GSTIN is upper-cased', () => {
    expect(parse(businessSchema, { ...business, gstin: '27aapfu0939f1zv' }).gstin).toBe('27AAPFU0939F1ZV');
  });

  test('invalid GSTIN is rejected with a plain message', () => {
    expect(() => parse(businessSchema, { ...business, gstin: '27AAPFU0939F1ZW' })).toThrow('GSTIN is not valid');
  });

  test('unknown state is rejected', () => {
    expect(() => parse(businessSchema, { ...business, state_code: '99' })).toThrow('Choose a state');
  });

  test('name is required', () => {
    expect(() => parse(businessSchema, { ...business, name: ' ' })).toThrow('Business name is required');
  });
});

import { itemSchema, stockEntrySchema } from './schemas';

describe('itemSchema', () => {
  const item = { name: 'SMPS 12V 2A', kind: 'product', unit: 'pcs', gst_rate: '18', sale_rate: '250', purchase_rate: '', low_stock_qty: '' };
  test('rupee rates become paise; blanks become 0', () => {
    const r = parse(itemSchema, item);
    expect([r.sale_rate_paise, r.purchase_rate_paise, r.low_stock_qty, r.gst_rate]).toEqual([25000, 0, 0, 18]);
  });
  test('bad rate and bad GST are rejected', () => {
    expect(() => parse(itemSchema, { ...item, sale_rate: 'abc' })).toThrow('Enter an amount like 1250.50');
    expect(() => parse(itemSchema, { ...item, gst_rate: '15' })).toThrow('Choose a GST rate');
  });
});

describe('stockEntrySchema', () => {
  const base = { id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b', item_id: '9b0f6a8e-2c1d-4c55-9a51-6f4f0a1b2c3d', date: '2026-11-30', qty: '30', direction: 'in', reason: '' };
  test('used is stored negative, made positive', () => {
    expect(parse(stockEntrySchema, { ...base, kind: 'used' }).qty).toBe(-30);
    expect(parse(stockEntrySchema, { ...base, kind: 'made' }).qty).toBe(30);
  });
  test('adjust follows the In/Out choice and needs a reason', () => {
    expect(() => parse(stockEntrySchema, { ...base, kind: 'adjust' })).toThrow('Write a reason');
    expect(parse(stockEntrySchema, { ...base, kind: 'adjust', direction: 'out', reason: 'damaged' }).qty).toBe(-30);
  });
  test('qty must be more than zero', () => {
    expect(() => parse(stockEntrySchema, { ...base, kind: 'made', qty: '0' })).toThrow('Quantity must be more than 0');
  });
});

import { partySchema } from './schemas';

describe('partySchema', () => {
  const p = { name: 'Shah Traders', kind: 'customer', gstin: '', state_code: '24', phone: '', address: '', opening: '1,000', opening_side: 'receive' };
  test('opening balance sign follows the toggle', () => {
    expect(parse(partySchema, p).opening_balance_paise).toBe(100000);
    expect(parse(partySchema, { ...p, opening_side: 'pay' }).opening_balance_paise).toBe(-100000);
    expect(parse(partySchema, { ...p, opening: '' }).opening_balance_paise).toBe(0);
  });
  test('state is taken from GSTIN when left blank', () => {
    expect(parse(partySchema, { ...p, gstin: '27AAPFU0939F1ZV', state_code: '' }).state_code).toBe('27');
  });
  test('GSTIN state must match the chosen state', () => {
    expect(() => parse(partySchema, { ...p, gstin: '27AAPFU0939F1ZV', state_code: '24' })).toThrow('GSTIN belongs to state 27');
  });
  test('state required without GSTIN', () => {
    expect(() => parse(partySchema, { ...p, state_code: '' })).toThrow('Choose a state');
  });
});

import { expenseSchema, paymentSchema, paymentSplitSchema, workerDaySchema, workerSchema } from './schemas';

describe('paymentSchema', () => {
  const pay = { id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b', party_id: '9b0f6a8e-2c1d-4c55-9a51-6f4f0a1b2c3d', date: '2026-11-30', direction: 'in', mode: 'upi', amount: '2,000', reference: '' };
  test('amount becomes paise; empty links become null', () => {
    const r = parse(paymentSchema, { ...pay, invoice_id: '', purchase_id: '' });
    expect([r.amount_paise, r.invoice_id, r.purchase_id, r.reference]).toEqual([200000, null, null, null]);
  });
  test('zero amount is rejected', () => {
    expect(() => parse(paymentSchema, { ...pay, amount: '0' })).toThrow('Amount must be more than 0');
  });
  test('cannot link both an invoice and a purchase', () => {
    expect(() => parse(paymentSchema, { ...pay, invoice_id: pay.party_id, purchase_id: pay.party_id })).toThrow('either an invoice or a purchase');
  });
});

describe('expenseSchema', () => {
  test('category required, amount positive', () => {
    const e = { id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b', date: '2026-11-30', category: 'Electricity', amount: '1500', mode: 'bank', note: '' };
    expect(parse(expenseSchema, e).amount_paise).toBe(150000);
    expect(() => parse(expenseSchema, { ...e, category: ' ' })).toThrow('Category is required');
    expect(() => parse(expenseSchema, { ...e, amount: '' })).toThrow('Amount must be more than 0');
  });
});

describe('paymentSplitSchema', () => {
  const base = { id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b', id2: '3e8b9c4a-5d6f-4a7b-8c9d-0e1f2a3b4c5d', party_id: '2d7a8b3f-4c5e-4f6a-9b0c-1d2e3f4a5b6c',
    date: '2026-12-03', direction: 'in', mode: 'cash', reference: '', invoice_id: '', purchase_id: '' };
  test('one row per shop with money; the second row gets id2', () => {
    const rows = parse(paymentSplitSchema, { ...base, amount_1: '800', amount_2: '200' });
    expect(rows.map((r) => [r.id, r.shop_id, r.amount_paise])).toEqual([[base.id, 1, 80000], [base.id2, 2, 20000]]);
    const one = parse(paymentSplitSchema, { ...base, amount_1: '', amount_2: '500' });
    expect(one.map((r) => [r.id, r.shop_id, r.amount_paise])).toEqual([[base.id, 2, 50000]]);
  });
  test('nothing entered is refused', () => {
    expect(() => parse(paymentSplitSchema, { ...base, amount_1: '', amount_2: '0' })).toThrow('Amount must be more than 0');
  });
});

describe('workers', () => {
  test('worker: rupees to paise, Sunday off, times checked', () => {
    const w = parse(workerSchema, { name: 'Ramesh', salary: '15000', start_time: '09:00', end_time: '19:00', weekly_off: '0', joined_on: '2026-12-01' });
    expect(w).toMatchObject({ monthly_salary_paise: 1500000, weekly_off: 0, left_on: null });
    expect(parse(workerSchema, { name: 'A', salary: '1', start_time: '09:00', end_time: '19:00', weekly_off: 'none', joined_on: '2026-12-01' }).weekly_off).toBeNull();
    expect(() => parse(workerSchema, { name: 'A', salary: '1', start_time: '19:00', end_time: '09:00', joined_on: '2026-12-01' })).toThrow('Exit time');
  });
  test('day: hours needed only for left early and overtime', () => {
    const base = { worker_id: '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b', date: '2026-12-03' };
    expect(parse(workerDaySchema, { ...base, kind: 'absent', hours: '3' }).hours).toBeNull();
    expect(parse(workerDaySchema, { ...base, kind: 'short', hours: '3' }).hours).toBe(3);
    expect(() => parse(workerDaySchema, { ...base, kind: 'overtime', hours: '' })).toThrow('Enter hours');
  });
});
