import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

let db: DB;
let customer: string;
let supplier: string;
beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (name, state_code) values ('Test', '24')`);
  // Customer owes us 10,000; we owe the supplier 6,000.
  customer = (await db.query<{ id: string }>(`insert into party (name, state_code, opening_balance_paise) values ('Patel', '24', 1000000) returning id`)).rows[0].id;
  supplier = (await db.query<{ id: string }>(`insert into party (name, kind, state_code, opening_balance_paise) values ('Navkar', 'supplier', '24', -600000) returning id`)).rows[0].id;
});
afterEach(async () => { await db.close(); });

const balance = async (id: string) =>
  Number((await ownerQuery<{ b: string }>(db, 'select balance_paise b from party_balance where party_id = $1', [id]))[0].b);
const transfer = (id: string, amount = 600000, from = customer, to = supplier) =>
  ownerQuery(db, 'select save_transfer($1, $2, $3, $4, $5, $6)', [id, '2026-12-01', from, to, amount, 'NEFT 123']);

test('customer pays our supplier: both balances go down by the amount', async () => {
  await transfer(randomUUID());
  expect(await balance(customer)).toBe(400000);
  expect(await balance(supplier)).toBe(0);
  const rows = await ownerQuery<{ reference: string; direction: string }>(db, `select reference, direction from payment order by direction`);
  expect(rows).toEqual([{ reference: 'to Navkar, NEFT 123', direction: 'in' }, { reference: 'from Patel, NEFT 123', direction: 'out' }]);
});

test('a retried save does not double it', async () => {
  const id = randomUUID();
  await transfer(id);
  await transfer(id);
  expect(await balance(customer)).toBe(400000);
});

test('deleting one side deletes both; restoring brings both back', async () => {
  await transfer(randomUUID());
  const [leg] = await ownerQuery<{ id: string }>(db, `select id from payment where direction = 'in'`);
  await ownerQuery(db, `select set_deleted('payment', $1, true)`, [leg.id]);
  expect(await balance(customer)).toBe(1000000);
  expect(await balance(supplier)).toBe(-600000);
  await ownerQuery(db, `select set_deleted('payment', $1, false)`, [leg.id]);
  expect(await balance(customer)).toBe(400000);
  expect(await balance(supplier)).toBe(0);
});

test('same party twice, zero amount and locked month are refused', async () => {
  await expect(transfer(randomUUID(), 100, customer, customer)).rejects.toThrow(/two different parties/);
  await expect(transfer(randomUUID(), 0)).rejects.toThrow(/more than 0/);
  await db.query(`update business_settings set locked_until = '2026-12-31'`);
  await expect(transfer(randomUUID())).rejects.toThrow(/month locked/);
});

test('a plain payment cannot pretend to be a transfer', async () => {
  await expect(db.query(`insert into payment (party_id, date, direction, mode, amount_paise) values ($1, '2026-12-01', 'in', 'transfer', 100)`, [customer]))
    .rejects.toThrow(/payment_transfer_check/);
});

test('a note is saved on both sides of a transfer and on a payment, and shows in the party ledger', async () => {
  await ownerQuery(db, 'select save_transfer($1, $2, $3, $4, $5, $6, $7, $8)', [randomUUID(), '2026-12-01', customer, supplier, 1000, '', 1, '  for Diwali order  ']);
  const notes = await ownerQuery<{ note: string }>(db, `select note from payment order by direction`);
  expect(notes).toEqual([{ note: 'for Diwali order' }, { note: 'for Diwali order' }]);
  await ownerQuery(db, `insert into payment (party_id, date, direction, mode, amount_paise, reference, note) values ($1, '2026-12-02', 'in', 'cash', 500, null, 'advance')`, [customer]);
  const refs = await ownerQuery<{ ref: string }>(db, `select ref from party_ledger where party_id = $1 and kind = 'payment_in' order by date`, [customer]);
  expect(refs.map((r) => r.ref)).toEqual(['Transfer to Navkar · for Diwali order', 'Cash · advance']);
});
