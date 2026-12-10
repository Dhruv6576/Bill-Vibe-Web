import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

// Replacement: customer brings back faulty pieces. The amount is credit on their account; stock does not move.
let db: DB;
let party: string;
let item: string;

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (name, state_code) values ('Test Electronics', '24')`);
  party = (await db.query<{ id: string }>(`insert into party (name, state_code, opening_balance_paise) values ('Shah Traders', '24', 100000) returning id`)).rows[0].id;
  item = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('SMPS 12V 2A', 'product', 0) returning id`)).rows[0].id;
});
afterEach(async () => { await db.close(); });

const add = (amount: number, lines: unknown) => ownerQuery<{ id: string }>(db,
  `insert into replacement (party_id, date, amount_paise, lines, note) values ($1, '2026-12-10', $2, $3, 'burnt') returning id`, [party, amount, JSON.stringify(lines)]);

test('amount is credit in the ledger with the items listed; deleting takes it off', async () => {
  const [{ id }] = await add(30000, [{ item_id: item, name: 'SMPS 12V 2A', unit: 'pcs', qty: 2 }]);
  const row = await ownerQuery(db, `select kind, ref_shared, debit_paise::int, credit_paise::int, items from party_ledger where kind = 'replacement'`);
  expect(row).toEqual([{ kind: 'replacement', ref_shared: 'Replacement · burnt', debit_paise: 0, credit_paise: 30000, items: 'SMPS 12V 2A × 2 pcs' }]);
  expect((await ownerQuery<{ b: number }>(db, `select balance_paise::int as b from party_balance`))[0].b).toBe(70000);
  await ownerQuery(db, `update replacement set deleted_at = now() where id = $1`, [id]);
  expect((await ownerQuery<{ b: number }>(db, `select balance_paise::int as b from party_balance`))[0].b).toBe(100000);
});

test('needs at least one item and no negative amount', async () => {
  await expect(add(0, [])).rejects.toThrow();
  await expect(add(-1, [{ item_id: item, name: 'x', unit: 'pcs', qty: 1 }])).rejects.toThrow();
});
