import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, OWNER, STRANGER } from './db';

let db: DB;
const ADMIN = '00000000-0000-0000-0000-0000000000cc';
const BOOK = '00000000-0000-0000-0000-00000000b001';
beforeEach(async () => {
  db = await newDb();
  await db.query('insert into app_admin values ($1)', [ADMIN]);
  expect(await adm('admin_enter()')).toBe(true);
});
afterEach(async () => { await db.close(); });

/** One query as a login session of the owner (or another user). */
const q = <T = Record<string, unknown>>(session: string | null, sql: string, params: unknown[] = [], uid = OWNER) => db.transaction(async (tx) => {
  await tx.exec(`set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ sub: uid, ...(session && { session_id: session }) })}'`);
  return (await tx.query<T>(sql, params)).rows;
});
const val = async <T = unknown>(session: string | null, sql: string, params: unknown[] = [], uid = OWNER) =>
  Object.values((await q(session, sql, params, uid))[0])[0] as T;
/** One query as the phone app: no login at all. */
const anon = <T = unknown>(sql: string, params: unknown[] = []) => db.transaction(async (tx) => {
  await tx.exec(`set local role anon; set local request.jwt.claims = '{}'`);
  return Object.values((await tx.query<Record<string, unknown>>(sql, params)).rows[0])[0] as T;
});

/** One function call as the admin's login. */
const adm = <T = unknown>(call: string, params: unknown[] = [], session = 'admin') => val<T>(session, `select ${call}`, params, ADMIN);

type Phone = { id: string; secret: string };
type Status = { enabled: boolean; seconds_left: number; last: { by: string } | null };
const pair = async () => anon<Phone>('select key_pair($1, $2)', [await adm('admin_pair_start($1)', [BOOK]), 'Test phone']);
const tap = (p: Phone) => anon<Status>('select key_phone_open($1, $2)', [p.id, p.secret]);
const unlock = (session: string, device = 'Chrome on Windows') => val<string>(session, 'select key_use($1)', [device]);
const book = (session: string | null) => val<string | null>(session, 'select current_book()');
const both = (session: string | null) => val<boolean>(session, 'select all_shops()');
/** Paired, tested, codes printed, switched on by the admin; then session s1 unlocked with a tap. */
const turnOn = async () => {
  const phone = await pair();
  await tap(phone);
  expect(await adm('admin_key_test($1)', [BOOK])).toBe(true);
  const codes = await adm<string[]>('admin_codes_new($1)', [BOOK]);
  await adm('admin_key_enable($1, true)', [BOOK]);
  expect(await both('s1')).toBe(false);
  await tap(phone);
  expect(await unlock('s1')).toBe('ok');
  return { phone, codes };
};

test('off (the default): nothing changes, with or without a session id', async () => {
  expect(await book(null)).not.toBeNull();
  expect(await book('s1')).not.toBeNull();
  expect(await val('s1', 'select key_gate()')).toEqual({ enabled: false, approved: true, all_shops: true });
  expect(await unlock('s1')).toBe('off');
});

test('cannot be switched on before phone, test tap and backup codes', async () => {
  await expect(adm('admin_key_enable($1, true)', [BOOK])).rejects.toThrow(/no phone/);
  const phone = await pair();
  await expect(adm('admin_key_enable($1, true)', [BOOK])).rejects.toThrow(/not tested/);
  expect(await adm('admin_key_test($1)', [BOOK])).toBe(false);
  await tap(phone);
  expect(await adm('admin_key_test($1)', [BOOK])).toBe(true);
  await expect(adm('admin_key_enable($1, true)', [BOOK])).rejects.toThrow(/no codes/);
  expect(await book('other')).not.toBeNull();
});

test('on: a login unlocked with a tap has both shops, every other login gets shop 1 only', async () => {
  await turnOn();
  expect(await both('s1')).toBe(true);
  for (const s of ['other', null]) {
    expect(await both(s)).toBe(false);
    expect(await book(s)).not.toBeNull();
  }
});

test('unlocking without a tap drops a login back to shop 1; the next tap brings both shops back', async () => {
  const { phone } = await turnOn();
  expect(await unlock('s1')).toBe('dropped');
  expect(await both('s1')).toBe(false);
  expect(await unlock('s1')).toBe('shop1');
  await tap(phone);
  expect(await unlock('s1')).toBe('ok');
  expect(await both('s1')).toBe(true);
});

test('a tap opens both shops for exactly one login, and shows which device', async () => {
  const { phone } = await turnOn();
  expect(await unlock('s2')).toBe('shop1');
  const s = await tap(phone);
  expect(s.seconds_left).toBeGreaterThan(55);
  expect(s.seconds_left).toBeLessThanOrEqual(60);
  expect(await unlock('s2', 'Firefox on Linux')).toBe('ok');
  expect(await both('s2')).toBe(true);
  expect(await unlock('s3')).toBe('shop1');
  expect(await both('s3')).toBe(false);
  const after = await anon<Status>('select key_phone_status($1, $2)', [phone.id, phone.secret]);
  expect(after.seconds_left).toBe(0);
  expect(after.last?.by).toBe('Firefox on Linux');
});

test('tapping twice still allows only one login', async () => {
  const { phone } = await turnOn();
  await tap(phone); await tap(phone);
  expect(await unlock('s2')).toBe('ok');
  expect(await unlock('s3')).toBe('shop1');
});

test('the minute ends', async () => {
  const { phone } = await turnOn();
  await tap(phone);
  await db.query(`update key_window set expires_at = now() - interval '1 second' where used_at is null`);
  expect(await unlock('s2')).toBe('shop1');
});

test('wrong, used or expired pairing code; wrong secret; removed phone', async () => {
  const code = await adm<string>('admin_pair_start($1)', [BOOK]);
  await expect(anon(`select key_pair('AAAAAAAA', 'x')`)).rejects.toThrow(/wrong code/);
  const first = await anon<Phone>('select key_pair($1, $2)', [`${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`, 'ok']);
  await expect(anon('select key_pair($1, $2)', [code, 'again'])).rejects.toThrow(/wrong code/);
  const late = await adm<string>('admin_pair_start($1)', [BOOK]);
  await db.query(`update key_pairing set expires_at = now() - interval '1 second'`);
  await expect(anon('select key_pair($1, $2)', [late, 'late'])).rejects.toThrow(/wrong code/);

  const { phone } = await turnOn();
  await expect(tap({ ...phone, secret: 'nope' })).rejects.toThrow(/not paired/);
  await expect(tap({ ...phone, secret: '' })).rejects.toThrow(/not paired/);
  await tap(phone);
  const second = await pair();
  await tap(second);
  await adm('admin_phone_remove($1, $2)', [BOOK, phone.id]);
  await expect(tap(phone)).rejects.toThrow(/not paired/);
  await tap(second);
  await adm('admin_phone_remove($1, $2)', [BOOK, first.id]);
  await tap(second);
  await expect(adm('admin_phone_remove($1, $2)', [BOOK, second.id])).rejects.toThrow(/last phone/);
});

test('backup code opens once, also for a login from a new device', async () => {
  const { codes } = await turnOn();
  expect(new Set(codes).size).toBe(10);
  expect(await anon(`select key_backup_open('WRONGCODE2')`)).toBe(false);
  expect(await anon('select key_backup_open($1)', [codes[0]])).toBe(true);
  expect(await unlock('s2')).toBe('ok');
  expect(await anon('select key_backup_open($1)', [codes[0]])).toBe(false);
  expect(await unlock('s3')).toBe('shop1');
});

const ADMIN_CALLS = [`admin_page()`, `admin_page('${BOOK}')`, `admin_pair_start('${BOOK}')`, `admin_phone_remove('${BOOK}', '${BOOK}')`, `admin_codes_new('${BOOK}')`,
  `admin_key_test('${BOOK}')`, `admin_key_enable('${BOOK}', false)`, `admin_lock_all('${BOOK}')`, `admin_export('${BOOK}', 'party')`];

test('admin: a login that did not enter gets nothing; entering needs no tap and leaves a waiting tap alone', async () => {
  const { phone } = await turnOn();
  for (const c of ADMIN_CALLS) await expect(adm(c, [], 'a2'), c).rejects.toThrow(/log in again/);
  await tap(phone);
  expect(await adm('admin_enter()', [], 'a2')).toBe(true);
  expect(await unlock('s2')).toBe('ok');
  await adm('admin_key_enable($1, false)', [BOOK], 'a2');
  expect(await both('anyone')).toBe(true);
});

test('admin: ends after 10 minutes without use, after 12 hours, on leaving, when removed, and on "Lock everything"', async () => {
  const { phone } = await turnOn();
  const enter = async () => { expect(await adm('admin_enter()')).toBe(true); await adm('admin_page()'); };
  for (const end of [`update admin_session set seen_at = now() - interval '10 minutes 1 second'`, `update admin_session set entered_at = now() - interval '12 hours 1 second'`, 'leave', 'lock', 'delete from app_admin']) {
    await enter();
    if (end === 'leave') await adm('admin_leave()');
    else if (end === 'lock') await anon('select key_phone_lock_all($1, $2)', [phone.id, phone.secret]);
    else await db.exec(end);
    await expect(adm('admin_page()'), end).rejects.toThrow(/log in again/);
  }
});

test('admin functions are closed to the shop login, strangers and visitors; the admin login reads no table itself', async () => {
  await q('s1', `insert into party (name, state_code) values ('Shah', '24')`);
  for (const c of ADMIN_CALLS) {
    await expect(q('s1', `select ${c}`), c).rejects.toThrow(/log in again/);
    await expect(q('admin', `select ${c}`, [], STRANGER), c).rejects.toThrow(/log in again/); // even with the admin's session id
    await expect(anon(`select ${c}`), c).rejects.toThrow(/permission denied/);
  }
  expect(await val('s1', 'select admin_enter()')).toBe(false);
  expect(await val('x', 'select admin_enter()', [], STRANGER)).toBe(false);
  await expect(anon('select admin_enter()')).rejects.toThrow(/permission denied/);
  for (const t of ['app_admin', 'admin_session', 'backup_run', 'key_setting']) for (const u of [OWNER, ADMIN]) await expect(q('admin', `select * from ${t}`, [], u), t).rejects.toThrow(/permission denied/);
  expect(await q('admin', 'select * from party', [], ADMIN)).toEqual([]);
  await expect(q('admin', `insert into party (name, state_code) values ('X', '24')`, [], ADMIN)).rejects.toThrow();
  await expect(q('admin', `select _key_lock_all('${BOOK}')`, [], ADMIN)).rejects.toThrow(/permission denied/);
});

test('admin page and export: the chosen book only, both shops, deleted rows too', async () => {
  const other = '00000000-0000-0000-0000-00000000c003';
  await db.exec(`insert into book (id, name, is_test) values ('${other}', 'Practice', true)`);
  await turnOn();
  await q('s1', `insert into business_settings (id, name, short_name, state_code, invoice_prefix) values (1, 'Shree Hari Electronics', 'Shree Hari', '24', 'SHE'), (2, 'H&D', '', '24', 'HD')`);
  await q('s1', `insert into party (name, state_code, deleted_at) values ('Shah', '24', null), ('Old', '24', now())`);
  await db.exec(`insert into backup_run (ok, account, folder_id, at) values (true, 'a@b.c', 'F1', now() - interval '1 day'), (false, null, null, now())`);
  type Page = { book: string; shop: string; books: { name: string }[]; key: { enabled: boolean; codes: number; phones: unknown[] }; runs: { ok: boolean }[] };
  const page = await adm<Page>('admin_page()');
  expect(page).toMatchObject({ book: BOOK, shop: 'Shree Hari', key: { enabled: true, tested: true, codes: 10 }, photos: { count: 0, bytes: 0 } });
  expect(page.books.length).toBe(2);
  expect(page.runs.map((r) => r.ok)).toEqual([false, true]);
  expect((await adm<Page>('admin_page($1)', [other])).key).toEqual({ enabled: false, tested: false, codes: 0, phones: [] });
  expect((await adm<{ id: number }[]>(`admin_export($1, 'business_settings')`, [BOOK])).map((r) => r.id)).toEqual([1, 2]);
  expect((await adm<{ name: string }[]>(`admin_export($1, 'party')`, [BOOK])).map((r) => r.name).sort()).toEqual(['Old', 'Shah']);
  for (const t of ['stock_movement', 'invoice_line', 'purchase_line', 'purchase_parcel', 'replacement', 'cash_sale', 'worker_day', 'audit_log']) expect(Array.isArray(await adm('admin_export($1, $2)', [BOOK, t])), t).toBe(true);
  expect(await adm(`admin_export($1, 'party')`, [other])).toEqual([]);
  for (const t of ['key_phone', 'app_pin', 'app_owner', 'party; drop table party']) await expect(adm('admin_export($1, $2)', [BOOK, t]), t).rejects.toThrow(/not allowed/);
  await expect(adm(`admin_page('00000000-0000-0000-0000-00000000dddd')`)).rejects.toThrow(/no such book/);
});

test('admin "lock every device" ends shop logins and keeps the admin in', async () => {
  await turnOn();
  await adm('admin_lock_all($1)', [BOOK]);
  expect(await book('s1')).toBeNull();
  await adm('admin_page()');
});

test('handover keeps the owner in after "forgot PIN", once, and only for the same user', async () => {
  await turnOn();
  const token = await val<string>('s1', 'select key_handover_make()');
  await db.query(`insert into app_owner (user_id) values ($1)`, [STRANGER]);
  expect(await val('x', 'select key_handover_take($1)', [token], STRANGER)).toBe(false);
  expect(await val('s2', 'select key_handover_take($1)', [token])).toBe(true);
  expect(await both('s2')).toBe(true);
  expect(await val('s3', 'select key_handover_take($1)', [token])).toBe(false);
  expect(await val('shop1only', 'select key_handover_make()')).toBeNull();
  expect(await val('s4', 'select key_handover_take(null)')).toBe(false);
  expect(await both('s4')).toBe(false);
});

test('lock everything: every login, with or without a tap, reads and changes nothing until he logs in again', async () => {
  const { phone } = await turnOn();
  await q('s1', `insert into party (name, state_code) values ('Shah', '24')`);
  const old = '00000000-0000-0000-0000-00000000d001'; // logged in, but never unlocked since the key was switched on
  await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [old, OWNER]);
  await tap(phone);
  await anon('select key_phone_lock_all($1, $2)', [phone.id, phone.secret]);
  const tables = (await db.query<{ t: string }>(`select c.relname t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
    and has_table_privilege('authenticated', c.oid, 'select') and c.relname <> 'app_owner'`)).rows;
  expect(tables.length).toBeGreaterThan(10);
  for (const s of ['s1', old]) {
    expect(await book(s)).toBeNull();
    for (const { t } of tables) expect(await q(s, `select * from "${t}"`), t).toEqual([]);
    await expect(q(s, `insert into party (name, state_code) values ('X', '24')`)).rejects.toThrow();
    for (const f of ['has_pin()', `check_pin('1234')`, `set_pin(null, '1111')`, 'passkey_list()', 'key_handover_make()'])
      await expect(q(s, `select ${f}`), f).rejects.toThrow(/not allowed/);
  }
  // Neither a correct PIN nor a fresh tap revives an ended login; a new one works, and the old tap is gone.
  await tap(phone);
  expect(await unlock('s1')).toBe('ended');
  expect(await book('s1')).toBeNull();
  expect(await unlock('new')).toBe('ok');
});

test('books are separate: one book on, the other untouched; a tap never opens the other book', async () => {
  const { phone } = await turnOn();
  await db.exec(`insert into book (id, name) values ('00000000-0000-0000-0000-00000000c003', 'Other')`);
  await db.query(`insert into app_owner (user_id, book_id) values ($1, '00000000-0000-0000-0000-00000000c003')`, [STRANGER]);
  expect(await val('x', 'select current_book()', [], STRANGER)).toBe('00000000-0000-0000-0000-00000000c003');
  await db.exec(`insert into key_setting values ('00000000-0000-0000-0000-00000000c003', true, now())`);
  await tap(phone);
  expect(await val('x', `select key_use('d')`, [], STRANGER)).toBe('shop1');
});

test('people who are not owners, and logged-out visitors, get nothing', async () => {
  await expect(q('x', 'select key_gate()', [], STRANGER)).rejects.toThrow(/not allowed/);
  await expect(q('x', `select key_use('d')`, [], STRANGER)).rejects.toThrow(/not allowed/);
  for (const f of ['key_gate()', `key_use('d')`, `_key_open('00000000-0000-0000-0000-00000000b001', null, 60)`])
    await expect(anon(`select ${f}`), f).rejects.toThrow(/permission denied/);
  await expect(q('s1', `select _key_open('00000000-0000-0000-0000-00000000b001', null, 60)`)).rejects.toThrow(/permission denied/);
  await expect(q('s1', 'select * from key_phone')).rejects.toThrow(/permission denied/);
});
