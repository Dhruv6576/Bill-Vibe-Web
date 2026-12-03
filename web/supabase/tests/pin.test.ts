import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, as, ownerQuery, STRANGER } from './db';

let db: DB;
beforeEach(async () => { db = await newDb(); });
afterEach(async () => { await db.close(); });

const check = async (pin: string) => (await ownerQuery<{ r: string }>(db, 'select check_pin($1) r', [pin]))[0].r;
const hasPin = async () => (await ownerQuery<{ r: boolean }>(db, 'select has_pin() r'))[0].r;

test('no PIN until one is set', async () => {
  expect(await hasPin()).toBe(false);
  expect(await check('1234')).toBe('no_pin');
});

test('set, check, change PIN', async () => {
  await ownerQuery(db, `select set_pin(null, '4821')`);
  expect(await hasPin()).toBe(true);
  expect(await check('4821')).toBe('ok');
  expect(await check('0000')).toBe('wrong');
  await expect(ownerQuery(db, `select set_pin('1111', '9999')`)).rejects.toThrow(/current PIN is wrong/);
  await ownerQuery(db, `select set_pin('4821', '9999')`);
  expect(await check('9999')).toBe('ok');
});

test('PIN must be exactly 4 digits', async () => {
  await expect(ownerQuery(db, `select set_pin(null, '12a4')`)).rejects.toThrow(/4 digits/);
  await expect(ownerQuery(db, `select set_pin(null, '12345')`)).rejects.toThrow(/4 digits/);
});

test('five wrong PINs lock out, even the right one, until password login resets', async () => {
  await ownerQuery(db, `select set_pin(null, '4821')`);
  for (let i = 0; i < 4; i++) expect(await check('0000')).toBe('wrong');
  expect(await check('0000')).toBe('locked_out');
  expect(await check('4821')).toBe('locked_out');
  await ownerQuery(db, 'select reset_pin_failures()');
  expect(await check('4821')).toBe('ok');
});

test('the hash cannot be read and strangers cannot use the functions', async () => {
  await ownerQuery(db, `select set_pin(null, '4821')`);
  await expect(ownerQuery(db, 'select * from app_pin')).rejects.toThrow(/permission denied/);
  await expect(as(db, STRANGER, (tx) => tx.query(`select check_pin('4821')`))).rejects.toThrow(/not allowed/);
  await expect(as(db, STRANGER, (tx) => tx.query(`select set_pin(null, '1111')`))).rejects.toThrow(/not allowed/);
});

// Owner session with a password sign-in `ago` seconds back (the amr claim Supabase puts in the JWT).
const withPasswordLogin = (ago: number, sql: string) => db.transaction(async (tx) => {
  const amr = JSON.stringify([{ method: 'password', timestamp: Math.floor(Date.now() / 1000) - ago }]);
  await tx.exec(`set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa","amr":${amr}}'`);
  return tx.query(sql);
});

test('forgot PIN: a fresh password sign-in sets a new PIN without the old one', async () => {
  await ownerQuery(db, `select set_pin(null, '4821')`);
  await withPasswordLogin(10, `select reset_pin('2468')`);
  expect(await check('2468')).toBe('ok');
});

test('forgot PIN: an old sign-in, or none, is refused', async () => {
  await ownerQuery(db, `select set_pin(null, '4821')`);
  await expect(withPasswordLogin(3600, `select reset_pin('2468')`)).rejects.toThrow(/password again/);
  await expect(ownerQuery(db, `select reset_pin('2468')`)).rejects.toThrow(/password again/);
  expect(await check('4821')).toBe('ok');
});
