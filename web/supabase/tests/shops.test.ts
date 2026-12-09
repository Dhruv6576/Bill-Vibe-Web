import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

let db: DB;
let party: string;
let item: string;

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (id, name, state_code, invoice_prefix) values (1, 'Shree Hari', '24', 'SHE')`);
  await db.query(`insert into business_settings (id, name, state_code, invoice_prefix, gst_registered) values (2, 'H&D SMPS', '24', 'HD', false)`);
  party = (await db.query<{ id: string }>(`insert into party (name, state_code, opening_balance_paise) values ('Patel', '24', 5000) returning id`)).rows[0].id;
  item = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('SMPS 12V', 'product', 18) returning id`)).rows[0].id;
});
afterEach(async () => { await db.close(); });

const line = (gst: number) => ({
  item_id: item, description: 'SMPS 12V', hsn: '8504', qty: 1, unit: 'pcs', rate_paise: 10000, discount_pct: 0, gst_rate: gst,
  taxable_paise: 10000, cgst_paise: gst ? 900 : 0, sgst_paise: gst ? 900 : 0, igst_paise: 0,
});
const save = async (shop: number, gst: number, id = randomUUID()) => {
  const tax = gst ? 900 : 0;
  const header = {
    shop_id: shop, date: '2026-12-03', party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: 10000, cgst_paise: tax, sgst_paise: tax, igst_paise: 0, round_off_paise: 0,
    total_paise: 10000 + 2 * tax, notes: null,
  };
  return (await ownerQuery<{ id: string; doc_no: string }>(db, 'select * from save_invoice($1, $2, $3)', [id, header, JSON.stringify([line(gst)])]))[0];
};
const shopBalances = async () =>
  Object.fromEntries((await ownerQuery<{ shop_id: number; b: string }>(db, 'select shop_id, balance_paise b from party_shop_balance where party_id = $1', [party]))
    .map((r) => [r.shop_id, Number(r.b)]));

test('each shop numbers its own invoices', async () => {
  expect((await save(1, 18)).doc_no).toBe('SHE/2026-27/0001');
  expect((await save(2, 0)).doc_no).toBe('HD/2026-27/0001');
  expect((await save(1, 18)).doc_no).toBe('SHE/2026-27/0002');
  expect((await save(2, 0)).doc_no).toBe('HD/2026-27/0002');
});

test('the shop without GSTIN cannot bill GST', async () => {
  await expect(save(2, 18)).rejects.toThrow(/no GSTIN/);
});

test('an invoice cannot move to the other shop', async () => {
  const id = randomUUID();
  await save(1, 0, id);
  await expect(save(2, 0, id)).rejects.toThrow(/other shop/);
});

test('balances are kept per shop; the opening balance sits with shop 1; the total still adds up', async () => {
  await save(1, 18); // 11,800
  await save(2, 0); // 10,000
  await ownerQuery(db, `insert into payment (party_id, shop_id, date, direction, mode, amount_paise) values ($1, 2, '2026-12-03', 'in', 'cash', 4000)`, [party]);
  expect(await shopBalances()).toEqual({ 1: 5000 + 11800, 2: 6000 });
  const [total] = await ownerQuery<{ b: string }>(db, 'select balance_paise b from party_balance where party_id = $1', [party]);
  expect(Number(total.b)).toBe(5000 + 11800 + 6000);
});

test('each shop has its own opening balance; H&D can be "we owe them"', async () => {
  await ownerQuery(db, 'update party set opening_balance_2_paise = -3000 where id = $1', [party]);
  expect(await shopBalances()).toEqual({ 1: 5000, 2: -3000 });
  const [total] = await ownerQuery<{ b: string }>(db, 'select balance_paise b from party_balance where party_id = $1', [party]);
  expect(Number(total.b)).toBe(2000);
});

test('dashboard splits sales and dues by shop', async () => {
  await save(1, 18);
  await save(2, 0);
  const [{ s }] = await ownerQuery<{ s: { month_sales_paise: number; by_shop: { shop_id: number; month_sales_paise: number; to_receive_paise: number }[] } }>(
    db, `select dashboard_summary('2026-12-03') s`);
  expect(s.month_sales_paise).toBe(21800);
  expect(s.by_shop.map((b) => [b.shop_id, b.month_sales_paise, b.to_receive_paise])).toEqual([[1, 11800, 16800], [2, 10000, 10000]]);
});

test('a party transfer belongs to the chosen shop', async () => {
  const other = (await db.query<{ id: string }>(`insert into party (name, kind, state_code) values ('Navkar', 'supplier', '24') returning id`)).rows[0].id;
  await ownerQuery(db, 'select save_transfer($1, $2, $3, $4, $5, $6, $7)', [randomUUID(), '2026-12-03', party, other, 1000, '', 2]);
  expect(await shopBalances()).toEqual({ 1: 5000, 2: -1000 });
});

test('an invoice keeps its "print prices" choice and its parcels', async () => {
  const id = randomUUID();
  const header = {
    shop_id: 1, date: '2026-12-03', party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: 10000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0, total_paise: 10000,
    notes: null, show_amounts: false, show_bank: false, parcels: [[{ line: 1, qty: 1 }]],
  };
  await ownerQuery(db, 'select * from save_invoice($1, $2, $3)', [id, header, JSON.stringify([line(0)])]);
  const [row] = await ownerQuery<{ show_amounts: boolean; show_bank: boolean; parcels: unknown }>(db, 'select show_amounts, show_bank, parcels from invoice where id = $1', [id]);
  expect(row).toEqual({ show_amounts: false, show_bank: false, parcels: [[{ line: 1, qty: 1 }]] });
});

test('ledger lists a bill\'s items and opening rows carry the opening date', async () => {
  const inv = await save(1, 18);
  const rows = await ownerQuery<{ kind: string; source_id: string | null; items: string | null; date: string }>(db,
    `select kind, source_id, items, to_char(date, 'YYYY-MM-DD') date from party_ledger where party_id = $1`, [party]);
  expect(rows.find((r) => r.source_id === inv.id)?.items).toBe('SMPS 12V × 1 pcs');
  await ownerQuery(db, `update party set opening_date = '2026-04-01' where id = $1`, [party]);
  const opening = await ownerQuery<{ date: string; items: string | null }>(db,
    `select to_char(date, 'YYYY-MM-DD') date, items from party_ledger where party_id = $1 and kind = 'opening'`, [party]);
  expect(opening).toEqual([{ date: '2026-04-01', items: null }]);
});

test('invoice number typed by hand: used as is, refused if taken, next one continues after it', async () => {
  const saveNo = async (seq: number | null, id: string = randomUUID()) => {
    const tax = 900;
    const header = {
      shop_id: 1, date: '2026-12-03', party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
      bill_discount_paise: 0, taxable_paise: 10000, cgst_paise: tax, sgst_paise: tax, igst_paise: 0, round_off_paise: 0,
      total_paise: 10000 + 2 * tax, notes: null, seq,
    };
    return (await ownerQuery<{ id: string; doc_no: string }>(db, 'select * from save_invoice($1, $2, $3)', [id, header, JSON.stringify([line(18)])]))[0];
  };
  const next = async () => (await ownerQuery<{ n: number }>(db, `select next_invoice_seq(1, '2026-27') n`))[0].n;
  expect(await next()).toBe(1);
  expect((await saveNo(null)).doc_no).toBe('SHE/2026-27/0001');
  expect((await saveNo(9)).doc_no).toBe('SHE/2026-27/0009');
  expect(await next()).toBe(10);
  await expect(saveNo(9)).rejects.toThrow(/Invoice number 9 already exists/);
  expect((await saveNo(5)).doc_no).toBe('SHE/2026-27/0005'); // a free lower number is fine
  expect((await saveNo(null)).doc_no).toBe('SHE/2026-27/0010');
  // Edit with another number renumbers; with a taken one is refused.
  const a = await saveNo(null);
  expect(a.doc_no).toBe('SHE/2026-27/0011');
  expect((await saveNo(20, a.id)).doc_no).toBe('SHE/2026-27/0020');
  await expect(saveNo(9, a.id)).rejects.toThrow(/already exists/);
  expect(await next()).toBe(21);
});

test('a saved purchase cannot move to the other shop', async () => {
  const id = randomUUID();
  const header = (shop: number) => ({
    shop_id: shop, date: '2026-12-03', party_id: party, inter_state: false, supplier_bill_no: 'B1', freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: 10000, cgst_paise: 900, sgst_paise: 900, igst_paise: 0, round_off_paise: 0, total_paise: 11800, notes: null,
  });
  const ls = JSON.stringify([{ ...line(18), itc_eligible: true }]);
  await ownerQuery(db, 'select save_purchase($1, $2, $3)', [id, header(1), ls]);
  await ownerQuery(db, 'select save_purchase($1, $2, $3)', [id, header(1), ls]); // edit in the same shop is fine
  await expect(ownerQuery(db, 'select save_purchase($1, $2, $3)', [id, header(2), ls])).rejects.toThrow(/stays in its shop/);
});
