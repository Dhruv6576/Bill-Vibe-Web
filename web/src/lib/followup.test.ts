import { expect, test } from 'vitest';
import type { LedgerLite } from './allocation';
import { followUps } from './followup';

const row = (party_id: string, kind: string, date: string, debit = 0, credit = 0): LedgerLite & { party_id: string } =>
  ({ party_id, kind, date, source_id: `${party_id}-${date}`, created_at: `${date}T10:00:00Z`, debit_paise: debit, credit_paise: credit });

test('chases parties silent for 15+ days, longest first; skips recent payers and settled parties', () => {
  const rows = [
    row('a', 'invoice', '2026-10-01', 5000), row('a', 'payment_in', '2026-11-01', 0, 1000), // paid 32 days ago
    row('b', 'invoice', '2026-11-10', 3000), // never paid, bill 23 days ago
    row('c', 'invoice', '2026-10-01', 2000), row('c', 'payment_in', '2026-11-25', 0, 500), // paid 8 days ago
    row('d', 'invoice', '2026-09-01', 1000), row('d', 'payment_in', '2026-09-05', 0, 1000), // settled
  ];
  const dues = new Map([['a', 4000], ['b', 3000], ['c', 1500], ['d', 0]]);
  expect(followUps(rows, dues, '2026-12-03')).toEqual([
    { party_id: 'a', due: 4000, days: 32, since: '2026-11-01', paidBefore: true },
    { party_id: 'b', due: 3000, days: 23, since: '2026-11-10', paidBefore: false },
  ]);
});
