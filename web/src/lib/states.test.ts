import { expect, test } from 'vitest';
import { GST_STATES, isValidGstin, stateFromGstin } from './states';

test('state list includes Gujarat 24', () => {
  expect(GST_STATES.find((s) => s.code === '24')?.name).toBe('Gujarat');
});

test('stateFromGstin', () => {
  expect(stateFromGstin('24AABCS1429B1Z8')).toBe('24');
  expect(stateFromGstin('X')).toBe('');
});

test('isValidGstin checks pattern and checksum', () => {
  expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true);
  expect(isValidGstin('27AAPFU0939F1ZW')).toBe(false);
  expect(isValidGstin('27aapfu0939f1zv')).toBe(true);
  expect(isValidGstin('')).toBe(false);
});
