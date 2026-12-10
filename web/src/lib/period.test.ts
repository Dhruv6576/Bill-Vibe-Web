import { expect, test } from 'vitest';
import { periodRange } from './period';

test('periods from 10 Dec 2026', () => {
  const d = '2026-12-10';
  expect(periodRange('month', d)).toEqual({ from: '2026-12-01', to: d });
  expect(periodRange('last-month', d)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  expect(periodRange('quarter', d)).toEqual({ from: '2026-10-01', to: d });
  expect(periodRange('last-quarter', d)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
  expect(periodRange('fy', d)).toEqual({ from: '2026-04-01', to: d });
  expect(periodRange('last-fy', d)).toEqual({ from: '2025-04-01', to: '2026-03-31' });
  expect(periodRange('custom', d, { from: '2026-12-05', to: '2026-11-01' })).toEqual({ from: '2026-11-01', to: '2026-12-05' });
});

test('January to March sit in the FY that started last April', () => {
  expect(periodRange('fy', '2027-02-15')).toEqual({ from: '2026-04-01', to: '2027-02-15' });
  expect(periodRange('quarter', '2027-02-15').from).toBe('2027-01-01');
  expect(periodRange('last-quarter', '2027-02-15')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
});
