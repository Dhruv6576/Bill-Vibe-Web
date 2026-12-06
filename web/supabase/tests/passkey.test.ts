import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

// Fingerprint keys: only the owner, through the functions; the table itself is closed.
let db: DB;
beforeEach(async () => { db = await newDb(); });
afterEach(async () => { await db.close(); });

const list = () => ownerQuery<{ id: string; counter: number }>(db, 'select id, counter from passkey_list()');

test('add, use (counter only goes up), remove all', async () => {
  await ownerQuery(db, `select passkey_add('cred1', 'pk', 0, array['internal'], 'Android phone')`);
  expect(await list()).toEqual([{ id: 'cred1', counter: 0 }]);
  await ownerQuery(db, `select passkey_used('cred1', 5)`);
  await ownerQuery(db, `select passkey_used('cred1', 2)`);
  expect((await list())[0].counter).toBe(5);
  await ownerQuery(db, 'select passkey_remove_all()');
  expect(await list()).toEqual([]);
});

test('the table cannot be read directly', async () => {
  await expect(ownerQuery(db, 'select * from app_passkey')).rejects.toThrow(/permission denied/);
});
