import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { as, type DB, newDb, OWNER, ownerQuery, STRANGER } from './db';

let db: DB;
beforeEach(async () => { db = await newDb(); });
afterEach(async () => { await db.close(); });

const addParty = async (name = 'Shah Traders', opening = 0) =>
  (await ownerQuery<{ id: string }>(db,
    `insert into party (name, kind, state_code, opening_balance_paise) values ($1, 'customer', '24', $2) returning id`,
    [name, opening]))[0].id;

const addItem = async (name = 'SMPS 12V 2A') =>
  (await ownerQuery<{ id: string }>(db, `insert into item (name, kind) values ($1, 'product') returning id`, [name]))[0].id;

const move = (itemId: string, qty: number, kind = 'adjust', extra = `, reason, voided`, vals = `, 'count', false`) =>
  ownerQuery(db, `insert into stock_movement (item_id, date, qty, kind, source_kind${extra}) values ($1, '2026-11-30', $2, '${kind}', 'manual'${vals})`, [itemId, qty]);

describe('security', () => {
  test('stranger sees nothing and cannot insert', async () => {
    await addParty();
    const rows = await as(db, STRANGER, async (tx) => (await tx.query('select * from party')).rows);
    expect(rows).toHaveLength(0);
    await expect(as(db, STRANGER, (tx) => tx.query(`insert into party (name, kind, state_code) values ('X', 'customer', '24')`))).rejects.toThrow();
  });

  test('anonymous cannot read', async () => {
    await addParty();
    await expect(db.transaction(async (tx) => { await tx.exec('set local role anon'); return tx.query('select * from party'); })).rejects.toThrow(/permission denied/);
  });

  test('app cannot insert an already-voided movement', async () => {
    const item = await addItem();
    await expect(move(item, 5, 'adjust', ', reason, voided', `, 'x', true`)).rejects.toThrow();
  });

  test('owner can insert and read a party', async () => {
    await addParty();
    expect(await ownerQuery(db, 'select name from party')).toEqual([{ name: 'Shah Traders' }]);
  });

  test('owner cannot hard-delete business rows', async () => {
    const id = await addParty();
    await expect(ownerQuery(db, 'delete from party where id = $1', [id])).rejects.toThrow();
  });

  test('owner cannot write invoices or audit log directly', async () => {
    await expect(ownerQuery(db, `insert into doc_counter (kind, fy, last_seq) values ('invoice', '2026-27', 5)`)).rejects.toThrow();
    await expect(ownerQuery(db, `delete from audit_log`)).rejects.toThrow();
  });
});

describe('constraints', () => {
  test('stock movement with qty 0 is rejected', async () => {
    const item = await addItem();
    await expect(move(item, 0)).rejects.toThrow();
  });

  test('adjust without a reason is rejected', async () => {
    const item = await addItem();
    await expect(move(item, 5, 'adjust', '', '')).rejects.toThrow();
  });

  test('used must be negative, made must be positive', async () => {
    const item = await addItem();
    await expect(move(item, 5, 'used', '', '')).rejects.toThrow();
    await expect(move(item, -5, 'made', '', '')).rejects.toThrow();
  });

  test('item names are unique ignoring case', async () => {
    await addItem('SMPS 12V 2A');
    await expect(addItem('smps 12v 2a')).rejects.toThrow();
  });

  test('invalid GST rate is rejected', async () => {
    await expect(ownerQuery(db, `insert into item (name, kind, gst_rate) values ('X', 'product', 15)`)).rejects.toThrow();
  });
});

describe('views and functions', () => {
  test('item_stock sums non-voided movements', async () => {
    const item = await addItem();
    await move(item, 10);
    await move(item, -3);
    await move(item, 5);
    await db.query(`update stock_movement set voided = true where qty = 5`); // as superuser, like an RPC
    const [row] = await ownerQuery<{ qty: string }>(db, 'select qty from item_stock where item_id = $1', [item]);
    expect(Number(row.qty)).toBe(7);
  });

  test('item_stock is 0 for an item with no movements', async () => {
    const item = await addItem();
    const [row] = await ownerQuery<{ qty: string }>(db, 'select qty from item_stock where item_id = $1', [item]);
    expect(Number(row.qty)).toBe(0);
  });

  test('party_balance: opening + payments', async () => {
    await db.query(`insert into business_settings (name, state_code) values ('Test', '24')`); // payments belong to a shop
    const party = await addParty('Shah Traders', 100000);
    await ownerQuery(db, `insert into payment (party_id, date, direction, mode, amount_paise) values ($1, '2026-11-30', 'in', 'cash', 20000)`, [party]);
    await ownerQuery(db, `insert into payment (party_id, date, direction, mode, amount_paise) values ($1, '2026-11-30', 'out', 'upi', 5000)`, [party]);
    await ownerQuery(db, `insert into payment (party_id, date, direction, mode, amount_paise, deleted_at) values ($1, '2026-11-30', 'in', 'cash', 99900, now())`, [party]);
    const [row] = await ownerQuery<{ balance_paise: string }>(db, 'select balance_paise from party_balance where party_id = $1', [party]);
    expect(Number(row.balance_paise)).toBe(85000);
  });

  test('update writes an audit_log row with old and new values', async () => {
    const party = await addParty('Old Name');
    await ownerQuery(db, `update party set name = 'New Name' where id = $1`, [party]);
    const rows = await ownerQuery<{ old: { name: string }; new: { name: string }; actor: string }>(db,
      `select old, new, actor from audit_log where table_name = 'party' and action = 'UPDATE'`);
    expect(rows).toHaveLength(1);
    expect(rows[0].old.name).toBe('Old Name');
    expect(rows[0].new.name).toBe('New Name');
    expect(rows[0].actor).toBe(OWNER);
  });

  test('fy_label matches the TypeScript version', async () => {
    const [r] = await ownerQuery<{ a: string; b: string }>(db, `select fy_label('2026-03-31') a, fy_label('2026-04-01') b`);
    expect(r).toEqual({ a: '2025-26', b: '2026-27' });
  });
});

describe('idempotent saves (retry after a lost response)', () => {
  test('owner can upsert a party by id: second call edits, no duplicate', async () => {
    const id = '1c6f7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
    const up = (name: string) => ownerQuery(db,
      `insert into party (id, name, kind, state_code) values ($1, $2, 'customer', '24')
       on conflict (id) do update set name = excluded.name`, [id, name]);
    await up('First');
    await up('Second');
    expect(await ownerQuery(db, 'select name from party')).toEqual([{ name: 'Second' }]);
  });

  test('repeating a stock entry insert fails with a primary-key duplicate (treated as already saved)', async () => {
    const item = await addItem();
    const id = '2d7a8b3f-4c5e-4f6a-9b0c-1d2e3f4a5b6c';
    const ins = () => ownerQuery(db, `insert into stock_movement (id, item_id, date, qty, kind, source_kind) values ($1, $2, '2026-11-30', 5, 'made', 'manual')`, [id, item]);
    await ins();
    await expect(ins()).rejects.toThrow(/stock_movement_pkey/);
  });
});

describe('hardening', () => {
  test('internal helper functions are not callable by signed-in users', async () => {
    for (const fn of ['_assert_owner()', `_assert_unlocked('2026-01-01')`, `_set_invoice_status(gen_random_uuid(), true)`]) {
      await expect(ownerQuery(db, `select ${fn}`)).rejects.toThrow(/permission denied/);
    }
  });
});


describe('business branding', () => {
  test('owner saves tagline and contact person', async () => {
    await ownerQuery(db, `insert into business_settings (name, state_code, tagline, contact_person) values ('Shree Hari Electronic', '24', 'All Type SMPS Manufacturer', 'Bharat Bhalala')`);
    const [b] = await ownerQuery<{ tagline: string; contact_person: string }>(db, 'select tagline, contact_person from business_settings');
    expect(b).toEqual({ tagline: 'All Type SMPS Manufacturer', contact_person: 'Bharat Bhalala' });
  });
});
