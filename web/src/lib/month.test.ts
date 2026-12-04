import { describe, expect, it, test } from 'vitest';
import { clockTime, formatDate, formatDateTime, formatTime, monthLabel, monthRange, shiftMonth } from './month';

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

describe('shiftMonth / monthLabel / formatDate', () => {
  it('moves across year ends', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 0)).toBe('2026-11');
  });
  it('labels a month in words', () => {
    expect(monthLabel('2026-11')).toBe('November 2026');
  });
  it('formats ISO dates for people', () => {
    expect(formatDate('2026-12-02')).toBe('2 Dec 2026');
    expect(formatDate('')).toBe('');
  });
});

test('times are shown in India time whatever the server clock', () => {
  expect(formatTime('2026-12-03T16:12:00Z')).toBe('9:42 PM');
  expect(formatDateTime('2026-12-03T19:00:00Z')).toBe('4 Dec 2026, 12:30 AM');
  expect(clockTime('19:00:00')).toBe('7:00 PM');
  expect(clockTime('09:05')).toBe('9:05 AM');
  expect(clockTime('00:30:00')).toBe('12:30 AM');
  expect(clockTime('12:00:00')).toBe('12:00 PM');
  expect(formatTime(null)).toBe('');
});
