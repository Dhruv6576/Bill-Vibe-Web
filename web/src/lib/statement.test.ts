import { expect, test } from 'vitest';
import { statementFor } from './statement';

const row = (date: string, debit: number, credit: number) => ({ date, created_at: date, debit_paise: debit, credit_paise: credit });

test('opening as of from-date includes only earlier rows; closing follows the range', () => {
  const rows = [row('2026-10-05', 50000, 0), row('2026-11-02', 30000, 0), row('2026-11-10', 0, 20000), row('2026-12-01', 99900, 0)];
  const s = statementFor(rows, 10000, '2026-11-01', '2026-11-30');
  expect(s.opening).toBe(60000);
  expect(s.rows.map((r) => r.balance)).toEqual([90000, 70000]);
  expect(s.closing).toBe(70000);
});

test('empty range: closing equals opening', () => {
  expect(statementFor([], -5000, '2026-11-01', '2026-11-30')).toMatchObject({ opening: -5000, closing: -5000, rows: [] });
});
