import { describe, expect, it, test } from 'vitest';
import { allocateAll, allocateParty, autoSplit, type LedgerLite, oldestUnpaid, overdueBills, unpaidByParty } from './allocation';

const inv = (id: string, date: string, amt: number): LedgerLite => ({ kind: 'invoice', source_id: id, date, debit_paise: amt, credit_paise: 0, created_at: `${date}T10:00:00Z` });
const pay = (date: string, amt: number): LedgerLite => ({ kind: 'payment_in', source_id: `p-${date}-${amt}`, date, debit_paise: 0, credit_paise: amt, created_at: `${date}T11:00:00Z` });

describe('allocateParty: payments settle the oldest invoices first', () => {
  it('marks paid, partial and unpaid', () => {
    const s = allocateParty([inv('a', '2026-11-01', 1000), inv('b', '2026-11-05', 500), inv('c', '2026-11-09', 300), pay('2026-11-10', 1200)]);
    expect(s.get('a')).toEqual({ paid: 1000, due: 0, status: 'paid' });
    expect(s.get('b')).toEqual({ paid: 200, due: 300, status: 'partial' });
    expect(s.get('c')).toEqual({ paid: 0, due: 300, status: 'unpaid' });
  });

  it('settles an opening balance (they owed us) before any invoice', () => {
    const opening: LedgerLite = { kind: 'opening', source_id: null, date: '2026-04-01', debit_paise: 500, credit_paise: 0, created_at: '2026-04-01T00:00:00Z' };
    const s = allocateParty([opening, inv('a', '2026-11-01', 1000), pay('2026-11-10', 700)]);
    expect(s.get('a')).toEqual({ paid: 200, due: 800, status: 'partial' });
  });

  it('counts an advance or a purchase from the same party as paid towards invoices', () => {
    const purchase: LedgerLite = { kind: 'purchase', source_id: 'x', date: '2026-10-01', debit_paise: 0, credit_paise: 400, created_at: '2026-10-01T00:00:00Z' };
    const s = allocateParty([pay('2026-10-01', 600), purchase, inv('a', '2026-11-01', 1000)]);
    expect(s.get('a')).toEqual({ paid: 1000, due: 0, status: 'paid' });
  });

  it('money paid out to the party reduces what settles invoices', () => {
    const out: LedgerLite = { kind: 'payment_out', source_id: 'o', date: '2026-11-02', debit_paise: 300, credit_paise: 0, created_at: '2026-11-02T00:00:00Z' };
    const s = allocateParty([inv('a', '2026-11-01', 1000), pay('2026-11-01', 1000), out]);
    expect(s.get('a')).toEqual({ paid: 700, due: 300, status: 'partial' });
  });
});

describe('unpaidByParty', () => {
  it('counts bills still due and finds the oldest one', () => {
    const tag = (party_id: string, r: LedgerLite) => ({ ...r, party_id });
    const m = unpaidByParty([
      tag('x', inv('a', '2026-10-01', 1000)), tag('x', inv('b', '2026-10-05', 500)), tag('x', inv('c', '2026-11-01', 300)), tag('x', pay('2026-11-10', 1200)),
      tag('y', inv('d', '2026-09-01', 100)), tag('y', pay('2026-09-02', 100)),
    ]);
    expect(m.get('x')).toEqual({ bills: 2, oldest: '2026-10-05' });
    expect(m.has('y')).toBe(false);
  });
});

describe('two shops', () => {
  it('a payment to one shop never settles the other shop\'s bill', () => {
    const at = (shop_id: number, r: LedgerLite) => ({ ...r, party_id: 'x', shop_id });
    const s = allocateAll([at(1, inv('a', '2026-10-01', 1000)), at(2, inv('b', '2026-09-01', 500)), at(1, pay('2026-11-01', 1000))]);
    expect(s.get('a')?.status).toBe('paid');
    expect(s.get('b')?.status).toBe('unpaid');
  });
});

describe('autoSplit', () => {
  const dues = [{ shop: 1, due: 1000, oldest: '2026-11-01' }, { shop: 2, due: 500, oldest: '2026-10-01' }];
  it('pays the shop with the older bill first', () => {
    expect(autoSplit(700, dues)).toEqual({ 1: 200, 2: 500 });
    expect(autoSplit(300, dues)).toEqual({ 1: 0, 2: 300 });
  });
  it('extra money becomes an advance with the first shop owed', () => {
    expect(autoSplit(2000, dues)).toEqual({ 1: 1000, 2: 500 + 500 });
    expect(autoSplit(100, [{ shop: 1, due: 0, oldest: null }, { shop: 2, due: 0, oldest: null }])).toEqual({ 1: 100, 2: 0 });
  });
  it('finds the oldest unpaid bill per party and shop', () => {
    const at = (shop_id: number, r: LedgerLite) => ({ ...r, party_id: 'x', shop_id });
    const m = oldestUnpaid([at(1, inv('a', '2026-10-01', 100)), at(1, pay('2026-10-02', 100)), at(1, inv('b', '2026-11-01', 100)), at(2, inv('c', '2026-09-01', 50))]);
    expect(m.get('x:1')).toBe('2026-11-01');
    expect(m.get('x:2')).toBe('2026-09-01');
  });
});

test('overdue: only bills past the due date with money still unpaid, longest late first', () => {
  const alloc = new Map([
    ['a', { paid: 0, due: 500, status: 'unpaid' as const }],
    ['b', { paid: 100, due: 900, status: 'partial' as const }],
    ['c', { paid: 1000, due: 0, status: 'paid' as const }],
    ['d', { paid: 0, due: 300, status: 'unpaid' as const }],
  ]);
  const bills = [
    { id: 'a', party_id: 'p', doc_no: 'A', due_date: '2026-12-01' },
    { id: 'b', party_id: 'q', doc_no: 'B', due_date: '2026-11-20' },
    { id: 'c', party_id: 'p', doc_no: 'C', due_date: '2026-11-01' }, // paid
    { id: 'd', party_id: 'p', doc_no: 'D', due_date: '2026-12-06' }, // due today: not late yet
    { id: 'e', party_id: 'p', doc_no: 'E', due_date: null },
  ];
  expect(overdueBills(bills, alloc, '2026-12-06').map((o) => [o.doc_no, o.due, o.days])).toEqual([['B', 900, 16], ['A', 500, 5]]);
});
