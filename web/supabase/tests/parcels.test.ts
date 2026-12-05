import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, newDb, ownerQuery } from './db';

// Parcels on the way for a purchase: a reminder list, ticked when each parcel arrives.
let db: DB;
let purchase: string;

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (name, state_code) values ('Test Electronics', '24')`);
  const party = (await db.query<{ id: string }>(`insert into party (name, state_code) values ('Shah Traders', '24') returning id`)).rows[0].id;
  const item = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('SMPS 12V 2A', 'product', 0) returning id`)).rows[0].id;
  purchase = randomUUID();
  const lines = [{ item_id: item, description: 'x', hsn: null, qty: 10, unit: 'pcs', rate_paise: 100, discount_pct: 0, gst_rate: 0,
    taxable_paise: 1000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0 }];
  const header = { date: '2026-12-05', party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: 1000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0, total_paise: 1000, notes: null };
  await ownerQuery(db, 'select save_purchase($1, $2, $3)', [purchase, header, JSON.stringify(lines)]);
});
afterEach(async () => { await db.close(); });

const set = (dates: string[]) => ownerQuery(db, 'select set_purchase_parcels($1, $2::date[])', [purchase, dates]);
const live = () => ownerQuery<{ position: number; expected_date: string; arrived_on: string | null }>(db,
  `select position, expected_date::text, arrived_on::text from purchase_parcel where deleted_at is null order by position`);

test('saves one row per parcel with its expected day', async () => {
  await set(['2026-12-08', '2026-12-10']);
  expect(await live()).toEqual([
    { position: 1, expected_date: '2026-12-08', arrived_on: null },
    { position: 2, expected_date: '2026-12-10', arrived_on: null },
  ]);
});

test('editing keeps the arrival tick, hides parcels no longer wanted, and brings them back if added again', async () => {
  await set(['2026-12-08', '2026-12-10', '2026-12-12']);
  await ownerQuery(db, `update purchase_parcel set arrived_on = '2026-12-07' where position = 1`);
  await set(['2026-12-08']);
  expect(await live()).toEqual([{ position: 1, expected_date: '2026-12-08', arrived_on: '2026-12-07' }]);
  await set(['2026-12-08', '2026-12-15']);
  expect((await live()).map((p) => p.expected_date)).toEqual(['2026-12-08', '2026-12-15']);
  await set([]);
  expect(await live()).toEqual([]);
});
