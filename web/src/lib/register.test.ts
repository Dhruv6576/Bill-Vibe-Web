import { expect, test } from 'vitest';
import { withRunningBalance } from './register';

test('running balance in date order, same-day rows in entry order', () => {
  const rows = withRunningBalance([
    { date: '2026-11-05', qty: 5, created_at: '2026-11-05T10:00:00Z' },
    { date: '2026-11-01', qty: 10, created_at: '2026-11-01T09:00:00Z' },
    { date: '2026-11-05', qty: -8, created_at: '2026-11-05T09:00:00Z' },
  ]);
  expect(rows.map((r) => [r.date, r.qty, r.balance])).toEqual([
    ['2026-11-01', 10, 10],
    ['2026-11-05', -8, 2],
    ['2026-11-05', 5, 7],
  ]);
});

test('fractional quantities do not drift', () => {
  const rows = withRunningBalance([0.1, 0.2, 0.3].map((qty, i) => ({ date: '2026-11-01', qty, created_at: String(i) })));
  expect(rows[2].balance).toBe(0.6);
});

test('opening balance is added first', () => {
  expect(withRunningBalance([{ date: '2026-11-01', qty: -3, created_at: '1' }], 10)[0].balance).toBe(7);
});
