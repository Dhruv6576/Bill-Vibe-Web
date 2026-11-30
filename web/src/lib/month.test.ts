import { expect, test } from 'vitest';
import { monthRange } from './month';

test('monthRange', () => {
  expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-12-01' });
  expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2027-01-01' });
  expect(() => monthRange('2026-13')).toThrow('Choose a month');
  expect(() => monthRange('nonsense')).toThrow('Choose a month');
});

import { safeMonth } from './month';

test('safeMonth', () => {
  expect(safeMonth('2026-11', '2000-01')).toBe('2026-11');
  expect(safeMonth('2026-13', '2000-01')).toBe('2000-01');
  expect(safeMonth(undefined, '2000-01')).toBe('2000-01');
});

import { monthEnd } from './month';

test('monthEnd', () => {
  expect(monthEnd('2026-10')).toBe('2026-10-31');
  expect(monthEnd('2028-02')).toBe('2028-02-29');
  expect(monthEnd('2026-12')).toBe('2026-12-31');
});
