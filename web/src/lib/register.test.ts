import { expect, test } from 'vitest';
import { openingDateFor, openingFor, withRunningBalance } from './register';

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

test('opening balance per shop, or both together', () => {
  const p = { opening_balance_paise: 5000, opening_balance_2_paise: -3000 };
  expect(openingFor(p, 1)).toBe(5000);
  expect(openingFor(p, 2)).toBe(-3000);
  expect(openingFor(p)).toBe(2000);
  expect(openingFor({ opening_balance_paise: 700 }, 2)).toBe(0);
});

test('opening date: per shop, or the earlier one that has an amount', () => {

  const p = { opening_balance_paise: 0, opening_balance_2_paise: 500, opening_date: '2026-01-01', opening_date_2: '2026-05-01' };
  expect(openingDateFor(p, 1)).toBe('2026-01-01');
  expect(openingDateFor(p, 2)).toBe('2026-05-01');
  expect(openingDateFor(p)).toBe('2026-05-01');
  expect(openingDateFor({ ...p, opening_balance_paise: 1 })).toBe('2026-01-01');
});
