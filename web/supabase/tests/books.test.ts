import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { as, type DB, newDb, OWNER } from './db';

// Two logins on one site, each with its own book. Neither may see or change the other's rows.
const TESTER = '00000000-0000-0000-0000-0000000000cc';
let db: DB;
let realParty: string;
let item: string;

const q = <R = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) =>
  as(db, uid, async (tx) => (await tx.query<R>(sql, params)).rows);

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into auth.users (id, email) values ($1, 'tester@test')`, [TESTER]);
  const [{ id: book }] = (await db.query<{ id: string }>(`insert into book (name) values ('Test book') returning id`)).rows;
  await db.query(`insert into app_owner (user_id, book_id) values ($1, $2)`, [TESTER, book]);
  // Each book sets up its own shop and a party, as that login.
  await q(OWNER, `insert into business_settings (id, name, state_code, invoice_prefix) values (1, 'Shree Hari', '24', 'SHE')`);
  await q(TESTER, `insert into business_settings (id, name, state_code, invoice_prefix) values (1, 'Demo Shop', '24', 'SHE')`);
  [{ id: realParty }] = await q<{ id: string }>(OWNER, `insert into party (name, state_code) values ('Real customer', '24') returning id`);
  await q(TESTER, `insert into party (name, state_code) values ('Dummy customer', '24')`);
  [{ id: item }] = await q<{ id: string }>(OWNER, `insert into item (name, kind, gst_rate) values ('SMPS', 'product', 0) returning id`);
});
afterEach(async () => { await db.close(); });

const invoice = (uid: string, party: string, id = randomUUID()) => q<{ doc_no: string }>(uid, 'select * from save_invoice($1, $2, $3)', [id, {
  shop_id: 1, date: '2026-12-03', party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
  bill_discount_paise: 0, taxable_paise: 100, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0, total_paise: 100, notes: null,
}, JSON.stringify([{ item_id: item, description: 'SMPS', hsn: null, qty: 1, unit: 'pcs', rate_paise: 100, discount_pct: 0, gst_rate: 0,
  taxable_paise: 100, cgst_paise: 0, sgst_paise: 0, igst_paise: 0 }])]);

test('each login sees only its own book', async () => {
  expect((await q<{ name: string }>(OWNER, 'select name from party')).map((r) => r.name)).toEqual(['Real customer']);
  expect((await q<{ name: string }>(TESTER, 'select name from party')).map((r) => r.name)).toEqual(['Dummy customer']);
  expect((await q<{ name: string }>(TESTER, 'select name from business_settings')).map((r) => r.name)).toEqual(['Demo Shop']);
  expect(await q(TESTER, 'select * from item')).toEqual([]);
});

test('same prefix, separate numbering per book', async () => {
  const [{ id: dummy }] = await q<{ id: string }>(TESTER, `select id from party`);
  expect((await invoice(OWNER, realParty))[0].doc_no).toBe('SHE/2026-27/0001');
  expect((await invoice(TESTER, dummy))[0].doc_no).toBe('SHE/2026-27/0001');
  expect(await q(TESTER, 'select doc_no from invoice')).toHaveLength(1);
  expect(await q(TESTER, `select * from party_balance where party_id = $1`, [realParty])).toEqual([]);
});

test('the test login cannot change the real book', async () => {
  const id = randomUUID();
  await invoice(OWNER, realParty, id);
  await expect(q(TESTER, 'select cancel_invoice($1)', [id])).rejects.toThrow(/not found/);
  await expect(invoice(TESTER, realParty, id)).rejects.toThrow(/not allowed/);
  await expect(q(TESTER, `select set_deleted('party', $1, true)`, [realParty])).rejects.toThrow(/not found/);
  await q(TESTER, `update party set name = 'hacked' where id = $1`, [realParty]);
  await expect(q(TESTER, `insert into party (name, state_code, book_id) values ('x', '24', (select book_id from app_owner where user_id = $1))`, [OWNER])).rejects.toThrow();
  expect((await q<{ name: string; status: string }>(OWNER, `select p.name, i.status from party p join invoice i on i.party_id = p.id`))).toEqual([{ name: 'Real customer', status: 'active' }]);
});

test('PIN and change history are per book', async () => {
  await q(OWNER, `select set_pin(null, '1111')`);
  expect((await q<{ r: boolean }>(TESTER, 'select has_pin() r'))[0].r).toBe(false);
  await q(TESTER, `select set_pin(null, '2222')`);
  expect((await q<{ r: string }>(OWNER, `select check_pin('1111') r`))[0].r).toBe('ok');
  expect((await q<{ r: string }>(TESTER, `select check_pin('1111') r`))[0].r).toBe('wrong');
  const tables = (await q<{ table_name: string; new: { name?: string } }>(TESTER, `select table_name, new from audit_log where table_name = 'party'`));
  expect(tables.map((r) => r.new.name)).toEqual(['Dummy customer']);
});
