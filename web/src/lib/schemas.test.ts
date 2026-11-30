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
  const base = { item_id: '9b0f6a8e-2c1d-4c55-9a51-6f4f0a1b2c3d', date: '2026-11-30', qty: '30', direction: 'in', reason: '' };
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
