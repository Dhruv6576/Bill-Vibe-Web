import { expect, test } from 'vitest';
import { analyse } from './replacement';

test('totals, ratios and rankings', () => {
  const a = analyse([
    { id: 'r1', date: '2026-11-03', party_id: 'p1', party: 'Patel', amount_paise: 30000, lines: [{ item_id: 'i1', name: 'SMPS 12V', unit: 'pcs', qty: 2 }, { item_id: 'i2', name: 'Adapter', unit: 'pcs', qty: 1 }] },
    { id: 'r2', date: '2026-12-01', party_id: 'p2', party: 'Shah', amount_paise: 0, lines: [{ item_id: 'i1', name: 'SMPS 12V', unit: 'pcs', qty: 5 }] },
  ], [
    { party_id: 'p1', item_id: 'i1', qty: 20 }, { party_id: 'p1', item_id: 'i2', qty: 10 }, { party_id: 'p2', item_id: 'i1', qty: 10 }, { party_id: 'p2', item_id: null, qty: 99 },
  ]);
  expect([a.count, a.qty, a.amount, a.soldQty]).toEqual([2, 8, 30000, 40]);
  expect(a.ratio).toBe(0.2);
  expect(a.byItem.map((i) => [i.name, i.qty, i.amount, i.sold])).toEqual([['SMPS 12V', 7, 20000, 30], ['Adapter', 1, 10000, 10]]);
  expect(a.byParty.map((p) => [p.name, p.qty, p.ratio])).toEqual([['Shah', 5, 0.5], ['Patel', 3, 0.1]]);
  expect(a.pairs[0]).toMatchObject({ party: 'Shah', item: 'SMPS 12V', ratio: 0.5 });
  expect(a.byMonth.get('2026-11')).toEqual({ qty: 3, amount: 30000 });
});

test('replaced but never sold in the period: no ratio, listed first', () => {
  const a = analyse([{ id: 'r', date: '2026-12-01', party_id: 'p', party: 'X', amount_paise: 100, lines: [{ item_id: 'i', name: 'A', unit: 'pcs', qty: 1 }] }], []);
  expect(a.ratio).toBeNull();
  expect(a.pairs[0].ratio).toBeNull();
});
