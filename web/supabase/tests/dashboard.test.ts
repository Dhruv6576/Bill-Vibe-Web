import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

let db: DB;
beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (name, state_code) values ('Test Electronics', '24')`);
});
afterEach(async () => { await db.close(); });

type Summary = { today_sales_paise: number; month_sales_paise: number; to_receive_paise: number; to_pay_paise: number;
  low_stock: { name: string; qty: number }[] };
const summary = async (today = '2026-11-30') =>
  (await ownerQuery<{ s: Summary }>(db, 'select dashboard_summary($1) s', [today]))[0].s;

async function invoice(party: string, item: string, date: string, totalPaise: number) {
  const id = randomUUID();
  const line = { item_id: item, description: 'x', qty: 1, unit: 'pcs', rate_paise: totalPaise, discount_pct: 0, gst_rate: 0,
    taxable_paise: totalPaise, cgst_paise: 0, sgst_paise: 0, igst_paise: 0 };
  const header = { date, party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: totalPaise, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0, total_paise: totalPaise };
  await ownerQuery(db, 'select * from save_invoice($1, $2, $3)', [id, header, JSON.stringify([line])]);
  return id;
}

test('sales count only active invoices; balances split into receive and pay', async () => {
  const a = (await db.query<{ id: string }>(`insert into party (name, state_code) values ('A', '24') returning id`)).rows[0].id;
  await db.query(`insert into party (name, state_code, opening_balance_paise) values ('B', '24', -7000)`);
  const item = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('SMPS', 'product', 0) returning id`)).rows[0].id;

  await invoice(a, item, '2026-11-30', 10000);
  const cancelled = await invoice(a, item, '2026-11-30', 5000);
  await ownerQuery(db, 'select cancel_invoice($1)', [cancelled]);
  await invoice(a, item, '2026-11-05', 2000);
  await invoice(a, item, '2026-10-31', 99900);

  const s = await summary();
  expect(s.today_sales_paise).toBe(10000);
  expect(s.month_sales_paise).toBe(12000);
  expect(s.to_receive_paise).toBe(10000 + 2000 + 99900);
  expect(s.to_pay_paise).toBe(7000);
});

test('low stock lists items at or below their level, and negative stock', async () => {
  const low = (await db.query<{ id: string }>(`insert into item (name, kind, low_stock_qty) values ('PCB', 'component', 10) returning id`)).rows[0].id;
  await db.query(`insert into item (name, kind) values ('No level set', 'component')`);
  const ok = (await db.query<{ id: string }>(`insert into item (name, kind, low_stock_qty) values ('Plenty', 'component', 10) returning id`)).rows[0].id;
  await db.query(`insert into stock_movement (item_id, date, qty, kind, source_kind) values ($1, '2026-11-30', 4, 'opening', 'manual'), ($2, '2026-11-30', 50, 'opening', 'manual')`, [low, ok]);
  const s = await summary();
  expect(s.low_stock.map((i) => i.name)).toEqual(['PCB']);
});
