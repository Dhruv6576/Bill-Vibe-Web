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
