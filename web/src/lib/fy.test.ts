import { expect, test } from 'vitest';
import { formatDocNo, fyLabel } from './fy';

test('fyLabel', () => {
  expect(fyLabel('2026-11-30')).toBe('2026-27');
  expect(fyLabel('2026-04-01')).toBe('2026-27');
  expect(fyLabel('2026-03-31')).toBe('2025-26');
  expect(fyLabel('2099-12-31')).toBe('2099-00');
});

test('formatDocNo', () => {
  expect(formatDocNo('BV', '2026-27', 1)).toBe('BV/2026-27/0001');
  expect(formatDocNo('INV', '2026-27', 12345)).toBe('INV/2026-27/12345');
});

import { todayIST } from './fy';

test('todayIST uses India time, not UTC', () => {
  expect(todayIST(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01');
  expect(todayIST(new Date('2026-11-30T10:00:00Z'))).toBe('2026-11-30');
});
