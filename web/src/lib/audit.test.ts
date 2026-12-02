import { expect, test } from 'vitest';
import { type AuditRow, changes, linkFor, subject, verb } from './audit';

const names = { party: new Map([['p1', 'Patel Electronics']]), item: new Map([['i1', 'SMPS 12V 5A']]) };
const row = (r: Partial<AuditRow>): AuditRow => ({ id: 1, at: '2026-12-02T10:00:00Z', table_name: 'invoice', row_id: 'x', action: 'INSERT', old: null, new: null, actor: null, ...r });

test('invoice added reads as a sentence', () => {
  const r = row({ new: { doc_no: 'SHE/2026-27/0001', party_id: 'p1', total_paise: 123450 } });
  expect(verb(r)).toBe('Added');
  expect(subject(r, names)).toBe('Invoice SHE/2026-27/0001 for Patel Electronics, ₹1,234.50');
  expect(linkFor(r)).toBe('/invoices/x');
});

test('edit lists only real changes, money in rupees, names not ids', () => {
  const r = row({ action: 'UPDATE', old: { party_id: 'p1', total_paise: 100, updated_at: 'a', notes: null }, new: { party_id: 'p1', total_paise: 250, updated_at: 'b', notes: 'Urgent' } });
  expect(verb(r)).toBe('Edited');
  expect(changes(r, names)).toEqual([
    { field: 'Total', from: '₹1.00', to: '₹2.50' },
    { field: 'Notes', from: '—', to: 'Urgent' },
  ]);
});

test('cancel, recycle bin and restore get their own words', () => {
  expect(verb(row({ action: 'UPDATE', old: { status: 'active' }, new: { status: 'cancelled' } }))).toBe('Cancelled');
  expect(verb(row({ action: 'UPDATE', old: { status: 'cancelled' }, new: { status: 'active' } }))).toBe('Restored');
  expect(verb(row({ table_name: 'party', action: 'UPDATE', old: { deleted_at: null }, new: { deleted_at: '2026-12-01' } }))).toBe('Moved to recycle bin');
  expect(verb(row({ table_name: 'party', action: 'UPDATE', old: { deleted_at: '2026-12-01' }, new: { deleted_at: null } }))).toBe('Restored');
});

test('payments and stock name the party and item', () => {
  expect(subject(row({ table_name: 'payment', new: { direction: 'in', party_id: 'p1', amount_paise: 500000, mode: 'upi' } }), names))
    .toBe('Money received from Patel Electronics, ₹5,000.00 by upi');
  expect(subject(row({ table_name: 'stock_movement', new: { kind: 'adjust', qty: '5.000', item_id: 'i1', reason: 'Count' } }), names))
    .toBe('Stock correction: +5 of SMPS 12V 5A (Count)');
});
