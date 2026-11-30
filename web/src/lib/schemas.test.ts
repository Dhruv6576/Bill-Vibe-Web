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
