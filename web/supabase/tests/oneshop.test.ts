import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, OWNER } from './db';

// App key on, unlocked without a tap ('pin'): shop 1 only. Unlocked with a tap ('tap'): everything.
type Session = 'pin' | 'tap';
const BOOK = '00000000-0000-0000-0000-00000000b001';
const DAY = '2026-12-03';
let db: DB;
let party: string;
let item: string;
let worker: string;
let bills: Record<number, string>;
let buys: Record<number, string>;

const q = <T = Record<string, unknown>>(s: Session, sql: string, params: unknown[] = []) => db.transaction(async (tx) => {
  await tx.exec(`set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ sub: OWNER, session_id: s })}'`);
  return (await tx.query<T>(sql, params)).rows;
});
const one = async <T = unknown>(s: Session, sql: string, params: unknown[] = []) => Object.values((await q(s, sql, params))[0])[0] as T;
const line = (qty: number) => JSON.stringify([{ item_id: item, description: 'SMPS', qty, unit: 'pcs', rate_paise: 10000, discount_pct: 0, gst_rate: 0,
  taxable_paise: qty * 10000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0 }]);
const head = (shop: number, qty: number) => ({ shop_id: shop, date: DAY, party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
  bill_discount_paise: 0, taxable_paise: qty * 10000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0, total_paise: qty * 10000, notes: null });
const invoice = async (s: Session, shop: number, qty: number, id: string = randomUUID()) => { await q(s, 'select * from save_invoice($1, $2, $3)', [id, head(shop, qty), line(qty)]); return id; };
const purchase = async (s: Session, shop: number, qty: number, id: string = randomUUID()) => { await q(s, 'select save_purchase($1, $2, $3)', [id, head(shop, qty), line(qty)]); return id; };
const SHOP_TABLES = ['invoice', 'purchase', 'payment', 'expense', 'cash_sale', 'replacement'];

beforeEach(async () => {
  db = await newDb();
  await db.exec(`insert into key_setting values ('${BOOK}', true, now());
    insert into key_session (session_id, user_id, book_id, all_shops) values ('tap', '${OWNER}', '${BOOK}', true)`);
  await q('tap', `insert into business_settings (id, name, state_code, invoice_prefix, gst_registered) values (1, 'Shree Hari', '24', 'SHE', true), (2, 'H&D', '24', 'HD', false)`);
  party = await one('tap', `insert into party (name, kind, state_code, opening_balance_paise, opening_balance_2_paise, opening_date_2) values ('Patel', 'both', '24', 5000, 7000, '2026-04-01') returning id`);
  item = await one('tap', `insert into item (name, kind, gst_rate) values ('SMPS', 'product', 18) returning id`);
  worker = await one('tap', `insert into worker (name, monthly_salary_paise, start_time, end_time, joined_on) values ('Ramesh', 1000000, '09:00', '18:00', '2026-01-01') returning id`);
  await q('tap', `insert into stock_movement (item_id, date, qty, kind, source_kind) values ($1, $2, 100, 'opening', 'manual')`, [item, DAY]);
  bills = { 1: await invoice('tap', 1, 2), 2: await invoice('tap', 2, 5) };
  buys = { 1: await purchase('tap', 1, 10), 2: await purchase('tap', 2, 20) };
  for (const shop of [1, 2]) {
    await q('tap', `insert into payment (party_id, shop_id, date, direction, mode, amount_paise) values ($1, $2, $3, 'in', 'cash', 1000)`, [party, shop, DAY]);
    await q('tap', `insert into expense (shop_id, date, category, amount_paise, mode) values ($1, $2, 'Tea', 500, 'cash')`, [shop, DAY]);
    await q('tap', `insert into cash_sale (shop_id, date, amount_paise, mode) values ($1, $2, 700, 'cash')`, [shop, DAY]);
    await q('tap', `insert into replacement (shop_id, party_id, date, lines) values ($1, $2, $3, '[{"name":"x","unit":"pcs","qty":1}]')`, [shop, party, DAY]);
    await q('tap', `insert into worker_payment (worker_id, shop_id, date, month, kind, amount_paise, mode) values ($1, $2, $3, '2026-12', 'salary', 400000, 'cash')`, [worker, shop, DAY]);
    await q('tap', 'select set_purchase_parcels($1, $2)', [buys[shop], [DAY]]);
    for (const [kind, id] of [['invoice', bills[shop]], ['purchase', buys[shop]]])
      await q('tap', `insert into attachment (kind, source_id, path, size_bytes) values ($1, $2, $3, 10)`, [kind, id, `${BOOK}/proofs/${kind}-${shop}.jpg`]);
  }
});
afterEach(async () => { await db.close(); });

test('reading: shop 1 rows only, and nothing anywhere mentions shop 2', async () => {
  for (const t of SHOP_TABLES) {
    expect((await q<{ shop_id: number }>('tap', `select shop_id from ${t} order by 1`)).map((r) => r.shop_id), t).toEqual([1, 2]);
    expect((await q<{ shop_id: number }>('pin', `select shop_id from ${t}`)).map((r) => r.shop_id), t).toEqual([1]);
  }
  expect(await q('pin', 'select id from business_settings')).toEqual([{ id: 1 }]);
  expect(await q('pin', 'select distinct invoice_id from invoice_line')).toEqual([{ invoice_id: bills[1] }]);
  expect(await q('pin', 'select distinct purchase_id from purchase_line')).toEqual([{ purchase_id: buys[1] }]);
  expect(await q('pin', 'select purchase_id from purchase_parcel')).toEqual([{ purchase_id: buys[1] }]);
  expect((await q('pin', 'select id from attachment')).length).toBe(2);
  expect((await q('tap', 'select id from attachment')).length).toBe(4);
  // Every readable table and view as text: no shop 2 name, number or document id. (party keeps its raw column: known limit.)
  const tables = (await db.query<{ t: string }>(`select c.relname t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
    and has_table_privilege('authenticated', c.oid, 'select') and c.relname not in ('party', 'worker_payment')`)).rows;
  for (const { t } of tables) {
    const text = JSON.stringify(await q('pin', `select * from "${t}"`));
    for (const secret of ['H&D', 'HD/', 'invoice-2', bills[2], buys[2]]) expect(text.includes(secret), `${secret} in ${t}`).toBe(false);
  }
});

test('balances and home figures are shop 1 alone; with a tap they are as before', async () => {
  // shop 1: 5000 opening + 20000 bill - 100000 purchase - 1000 received
  expect(await q('pin', 'select shop_id, balance_paise::int b from party_shop_balance')).toEqual([{ shop_id: 1, b: -76000 }]);
  expect(await one('pin', 'select balance_paise::int from party_balance')).toBe(-76000);
  // shop 2: 7000 + 50000 - 200000 - 1000
  expect(await one('tap', 'select balance_paise::int from party_balance')).toBe(-76000 - 144000);
  const home = await one<{ by_shop: { shop_id: number }[]; month_sales_paise: number }>('pin', `select dashboard_summary('${DAY}')`);
  expect(home.by_shop.map((s) => s.shop_id)).toEqual([1]);
  expect(Number(home.month_sales_paise)).toBe(20000);
});

test('stock counts both shops, or he would sell goods that are gone', async () => {
  const real = 100 - 2 - 5 + 10 + 20;
  expect(Number(await one('pin', 'select qty from item_stock'))).toBe(real);
  expect(Number(await one('tap', 'select qty from item_stock'))).toBe(real);
  expect((await q('pin', 'select id from stock_movement')).length).toBe(3);
  expect((await q('tap', 'select id from stock_movement')).length).toBe(5);
});

test('worker payments from both shops stay visible, so nobody is paid twice; shop 2 ones cannot be changed', async () => {
  expect(Number(await one('pin', 'select sum(amount_paise) from worker_payment'))).toBe(800000);
  await q('pin', 'update worker_payment set deleted_at = now() where shop_id = 1');
  await expect(q('pin', 'update worker_payment set deleted_at = now() where shop_id = 2')).rejects.toThrow(/cannot be changed here/);
});

test('editing a party keeps the shop 2 opening balance he cannot see', async () => {
  await q('pin', `insert into party (id, name, kind, state_code, opening_balance_paise, opening_balance_2_paise) values ($1, 'Patel Bros', 'both', '24', 6000, 0)
    on conflict (id) do update set name = excluded.name, opening_balance_paise = excluded.opening_balance_paise, opening_balance_2_paise = excluded.opening_balance_2_paise, opening_date_2 = excluded.opening_date_2`, [party]);
  expect(await q('tap', 'select name, opening_balance_paise::int a, opening_balance_2_paise::int b, opening_date_2::text d from party')).toEqual([{ name: 'Patel Bros', a: 6000, b: 7000, d: '2026-04-01' }]);
  const other = await one('tap', `insert into party (name, state_code, opening_balance_2_paise) values ('Only HD', '24', 900) returning id`);
  await expect(q('pin', `select set_deleted('party', $1, true)`, [other])).rejects.toThrow(/in use/);
});

test('writing: shop 1 works as always, shop 2 is refused through every door', async () => {
  await invoice('pin', 1, 3);
  await invoice('pin', 1, 4, bills[1]);
  await purchase('pin', 1, 1);
  await q('pin', `select save_transfer($1, $2, $3, $4, 100, '', 1)`, [randomUUID(), DAY, party, await one('pin', `insert into party (name, state_code) values ('New', '24') returning id`)]);
  const second = await one('tap', `select id from party where name = 'New'`);
  const no = /cannot be changed here|not found|fill business|row-level security|other shop/;
  await expect(invoice('pin', 2, 1)).rejects.toThrow(no);
  await expect(invoice('pin', 2, 1, bills[2])).rejects.toThrow(no);
  await expect(invoice('pin', 1, 1, bills[2])).rejects.toThrow(no);
  await expect(purchase('pin', 2, 1)).rejects.toThrow(no);
  await expect(purchase('pin', 1, 1, buys[2])).rejects.toThrow(no);
  await expect(q('pin', 'select cancel_invoice($1)', [bills[2]])).rejects.toThrow(no);
  await expect(q('pin', 'select set_purchase_parcels($1, $2)', [buys[2], [DAY]])).rejects.toThrow(no);
  await expect(q('pin', `select save_transfer($1, $2, $3, $4, 100, '', 2)`, [randomUUID(), DAY, party, second])).rejects.toThrow(no);
  for (const t of ['purchase', 'payment', 'expense']) {
    const id = (await db.query<{ id: string }>(`select id from ${t} where shop_id = 2`)).rows[0].id;
    await expect(q('pin', 'select set_deleted($1, $2, true)', [t, id]), t).rejects.toThrow(no);
  }
  await expect(q('pin', `insert into expense (shop_id, date, category, amount_paise, mode) values (2, $1, 'Tea', 1, 'cash')`, [DAY])).rejects.toThrow(no);
  await expect(q('pin', `insert into business_settings (id, name, state_code, invoice_prefix) values (2, 'x', '24', 'X') on conflict (book_id, id) do update set name = 'x'`)).rejects.toThrow(no);
  // Shop 2 is exactly as it was.
  expect(Number(await one('tap', 'select total_paise from invoice where id = $1', [bills[2]]))).toBe(50000);
  for (const t of SHOP_TABLES) expect(Number(await one('tap', `select count(*) from ${t} where shop_id = 2`)), t).toBe(1);
});

test('key off: every login sees both shops', async () => {
  await db.exec('update key_setting set enabled = false');
  for (const t of SHOP_TABLES) expect(Number(await one('pin', `select count(*) from ${t}`)), t).toBe(2);
  expect((await q('pin', 'select id from business_settings')).length).toBe(2);
  await invoice('pin', 2, 1);
});
