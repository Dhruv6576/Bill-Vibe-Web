import { afterEach, beforeEach, expect, test } from 'vitest';
import { as, type DB, newDb, OWNER } from './db';

// Proof photos stay inside their own book, like every other row.
const TESTER = '00000000-0000-0000-0000-0000000000cc';
const REAL = '00000000-0000-0000-0000-00000000b001';
let db: DB;
let testBook: string;
const q = <R = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) =>
  as(db, uid, async (tx) => (await tx.query<R>(sql, params)).rows);
const add = (uid: string, path: string) =>
  q(uid, `insert into attachment (kind, source_id, path, size_bytes) values ('payment', gen_random_uuid(), $1, 200000)`, [path]);

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into auth.users (id, email) values ($1, 'tester@test')`, [TESTER]);
  [{ id: testBook }] = (await db.query<{ id: string }>(`insert into book (name) values ('Test book') returning id`)).rows;
  await db.query(`insert into app_owner (user_id, book_id) values ($1, $2)`, [TESTER, testBook]);
});
afterEach(async () => { await db.close(); });

test('a photo is saved in its own book and the other login cannot see it', async () => {
  await add(OWNER, `${REAL}/proofs/a.jpg`);
  expect(await q(OWNER, 'select path from attachment')).toEqual([{ path: `${REAL}/proofs/a.jpg` }]);
  expect(await q(TESTER, 'select path from attachment')).toEqual([]);
});

test('a photo cannot point into another book\'s folder', async () => {
  await expect(add(TESTER, `${REAL}/proofs/a.jpg`)).rejects.toThrow();
});

test('removing a photo keeps the row (soft delete) and is recorded in the change history', async () => {
  await add(OWNER, `${REAL}/proofs/a.jpg`);
  await q(OWNER, 'update attachment set deleted_at = now()');
  expect((await q<{ n: number }>(OWNER, 'select count(*)::int n from attachment where deleted_at is not null'))[0].n).toBe(1);
  expect((await q<{ n: number }>(OWNER, `select count(*)::int n from audit_log where table_name = 'attachment'`))[0].n).toBe(2);
});

test('a cash sale is kept in its own book, is soft deleted, and can have a photo', async () => {
  await db.query(`insert into business_settings (name, state_code) values ('Test Electronics', '24')`);
  const [{ id }] = await q<{ id: string }>(OWNER, `insert into cash_sale (date, amount_paise, mode, note) values ('2026-12-05', 90000, 'cash', '2 SMPS walk-in') returning id`);
  expect(await q(TESTER, 'select id from cash_sale')).toEqual([]);
  await q(OWNER, `insert into attachment (kind, source_id, path, size_bytes) values ('cash_sale', $1, $2, 1000)`, [id, `${REAL}/proofs/c.jpg`]);
  await q(OWNER, 'update cash_sale set deleted_at = now()');
  expect((await q<{ n: number }>(OWNER, 'select count(*)::int n from cash_sale where deleted_at is null'))[0].n).toBe(0);
  await expect(q(OWNER, `insert into cash_sale (date, amount_paise, mode) values ('2026-12-05', 0, 'cash')`)).rejects.toThrow();
});
