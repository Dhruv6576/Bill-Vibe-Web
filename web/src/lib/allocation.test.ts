import { describe, expect, it } from 'vitest';
import { allocateParty, type LedgerLite, unpaidByParty } from './allocation';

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
