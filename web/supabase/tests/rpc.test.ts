import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type DB, newDb, OWNER, as, ownerQuery, STRANGER } from './db';

let db: DB;
let party: string;
let itemA: string;
let itemB: string;

beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (name, state_code) values ('Test Electronics', '24')`);
  party = (await db.query<{ id: string }>(`insert into party (name, state_code) values ('Shah Traders', '24') returning id`)).rows[0].id;
  itemA = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('SMPS 12V 2A', 'product', 0) returning id`)).rows[0].id;
  itemB = (await db.query<{ id: string }>(`insert into item (name, kind, gst_rate) values ('PCB SMPS-12-2', 'component', 0) returning id`)).rows[0].id;
});
afterEach(async () => { await db.close(); });

// GST 0% keeps totals trivial: total = qty * rate. Tax math is covered by gst.test.ts.
const lines = (...ls: [string, number][]) =>
  ls.map(([item_id, qty]) => ({
    item_id, description: 'x', hsn: '8504', qty, unit: 'pcs', rate_paise: 10000, discount_pct: 0, gst_rate: 0,
    taxable_paise: qty * 10000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0,
  }));
const header = (ls: ReturnType<typeof lines>, date = '2026-11-30') => {
  const taxable = ls.reduce((s, l) => s + l.taxable_paise, 0);
  return {
    date, party_id: party, place_of_supply: '24', inter_state: false, freight_paise: 0, packing_paise: 0,
    bill_discount_paise: 0, taxable_paise: taxable, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, round_off_paise: 0,
    total_paise: taxable, notes: null,
  };
};

const saveInvoice = async (id: string, ls: ReturnType<typeof lines>, date?: string) =>
  (await ownerQuery<{ id: string; doc_no: string }>(db, 'select * from save_invoice($1, $2, $3)', [id, header(ls, date), JSON.stringify(ls)]))[0];
const savePurchase = async (id: string, ls: ReturnType<typeof lines>) =>
  ownerQuery(db, 'select save_purchase($1, $2, $3)', [id, { ...header(ls), supplier_bill_no: 'S-1' }, JSON.stringify(ls)]);

const stock = async (item: string) =>
  Number((await ownerQuery<{ qty: string }>(db, 'select qty from item_stock where item_id = $1', [item]))[0].qty);
const balance = async () =>
  Number((await ownerQuery<{ b: string }>(db, 'select balance_paise b from party_balance where party_id = $1', [party]))[0].b);
const count = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n);

describe('save_invoice', () => {
  test('new invoices get sequential numbers', async () => {
    expect((await saveInvoice(randomUUID(), lines([itemA, 1]))).doc_no).toBe('INV/2026-27/0001');
    expect((await saveInvoice(randomUUID(), lines([itemA, 1]))).doc_no).toBe('INV/2026-27/0002');
  });

  test('numbering restarts each financial year', async () => {
    await saveInvoice(randomUUID(), lines([itemA, 1]), '2026-03-31');
    expect((await saveInvoice(randomUUID(), lines([itemA, 1]), '2026-04-01')).doc_no).toBe('INV/2026-27/0001');
  });

  test('retry with the same id is idempotent', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 4]));
    const again = await saveInvoice(id, lines([itemA, 4]));
    expect(again.doc_no).toBe('INV/2026-27/0001');
    expect(await count('select count(*) n from invoice')).toBe(1);
    expect(await count(`select last_seq n from doc_counter where kind = 'invoice'`)).toBe(1);
    expect(await stock(itemA)).toBe(-4);
  });

  test('edit replaces lines and stock movements', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 5]));
    await saveInvoice(id, lines([itemB, 2]));
    expect(await stock(itemA)).toBe(0);
    expect(await stock(itemB)).toBe(-2);
    expect(await count('select count(*) n from invoice_line')).toBe(1);
  });

  test('a bad line rolls back the whole invoice', async () => {
    const bad = lines([itemA, 1], [itemB, 1]);
    bad[1].qty = 0;
    await expect(saveInvoice(randomUUID(), bad)).rejects.toThrow();
    expect(await count('select count(*) n from invoice')).toBe(0);
    expect(await count('select count(*) n from invoice_line')).toBe(0);
    expect(await count('select count(*) n from stock_movement')).toBe(0);
    expect(await count('select count(*) n from doc_counter')).toBe(0);
  });

  test('header taxable must match lines', async () => {
    const ls = lines([itemA, 1]);
    await expect(ownerQuery(db, 'select * from save_invoice($1, $2, $3)',
      [randomUUID(), { ...header(ls), taxable_paise: 1, total_paise: 1 }, JSON.stringify(ls)])).rejects.toThrow(/does not match/);
  });

  test('client cannot set the full number text or status through the header; a typed seq is formatted by the server', async () => {
    const ls = lines([itemA, 1]);
    await ownerQuery(db, 'select * from save_invoice($1, $2, $3)',
      [randomUUID(), { ...header(ls), doc_no: 'HACK', status: 'cancelled', seq: 99 }, JSON.stringify(ls)]);
    expect((await db.query('select doc_no, status, seq from invoice')).rows).toEqual([{ doc_no: 'INV/2026-27/0099', status: 'active', seq: 99 }]);
  });

  test('negative stock is allowed', async () => {
    await saveInvoice(randomUUID(), lines([itemA, 3]));
    expect(await stock(itemA)).toBe(-3);
  });

  test('empty invoice is rejected', async () => {
    await expect(saveInvoice(randomUUID(), [])).rejects.toThrow(/at least one line/);
  });

  test('cannot move an invoice to another financial year', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 1]));
    await expect(saveInvoice(id, lines([itemA, 1]), '2027-04-01')).rejects.toThrow(/another financial year/);
  });

  test('stranger cannot save', async () => {
    const ls = lines([itemA, 1]);
    await expect(as(db, STRANGER, (tx) => tx.query('select * from save_invoice($1, $2, $3)', [randomUUID(), header(ls), JSON.stringify(ls)]))).rejects.toThrow(/not allowed/);
  });
});

describe('cancel and restore', () => {
  test('cancel restores stock and balance; restore brings them back', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 5]));
    expect([await stock(itemA), await balance()]).toEqual([-5, 50000]);
    await ownerQuery(db, 'select cancel_invoice($1)', [id]);
    expect([await stock(itemA), await balance()]).toEqual([0, 0]);
    await ownerQuery(db, 'select restore_invoice($1)', [id]);
    expect([await stock(itemA), await balance()]).toEqual([-5, 50000]);
  });

  test('cancelled numbers are never reused', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 1]));
    await ownerQuery(db, 'select cancel_invoice($1)', [id]);
    expect((await saveInvoice(randomUUID(), lines([itemA, 1]))).doc_no).toBe('INV/2026-27/0002');
  });

  test('cancelled invoice cannot be edited', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 1]));
    await ownerQuery(db, 'select cancel_invoice($1)', [id]);
    await expect(saveInvoice(id, lines([itemA, 2]))).rejects.toThrow(/cancelled/);
  });
});

describe('month lock', () => {
  beforeEach(async () => { await db.query(`update business_settings set locked_until = '2026-10-31'`); });

  test('cannot create in a locked month', async () => {
    await expect(saveInvoice(randomUUID(), lines([itemA, 1]), '2026-10-15')).rejects.toThrow(/month locked/);
  });

  test('cannot move an open invoice into a locked month, or edit/cancel a locked one', async () => {
    const id = randomUUID();
    await saveInvoice(id, lines([itemA, 1]), '2026-11-02');
    await expect(saveInvoice(id, lines([itemA, 1]), '2026-10-30')).rejects.toThrow(/month locked/);
    await db.query(`update business_settings set locked_until = '2026-11-30'`);
    await expect(saveInvoice(id, lines([itemA, 2]), '2026-12-01')).rejects.toThrow(/month locked/);
    await expect(ownerQuery(db, 'select cancel_invoice($1)', [id])).rejects.toThrow(/month locked/);
  });
});

describe('purchases', () => {
  test('purchase adds stock; delete and restore move it back and forth', async () => {
    const id = randomUUID();
    await savePurchase(id, lines([itemB, 500]));
    expect(await stock(itemB)).toBe(500);
    expect(await balance()).toBe(-5000000);
    await ownerQuery(db, `select set_deleted('purchase', $1, true)`, [id]);
    expect([await stock(itemB), await balance()]).toEqual([0, 0]);
    await ownerQuery(db, `select set_deleted('purchase', $1, false)`, [id]);
    expect(await stock(itemB)).toBe(500);
  });

  test('purchase edit is idempotent and replaces movements', async () => {
    const id = randomUUID();
    await savePurchase(id, lines([itemB, 10]));
    await savePurchase(id, lines([itemB, 7]));
    expect(await stock(itemB)).toBe(7);
    expect(await count('select count(*) n from purchase')).toBe(1);
  });

  test('itc_eligible is stored per line', async () => {
    const ls = lines([itemB, 1]).map((l) => ({ ...l, itc_eligible: false }));
    await ownerQuery(db, 'select save_purchase($1, $2, $3)', [randomUUID(), header(ls), JSON.stringify(ls)]);
    expect((await db.query('select itc_eligible from purchase_line')).rows).toEqual([{ itc_eligible: false }]);
  });
});

describe('set_deleted', () => {
  test('party in use by an active invoice cannot be deleted', async () => {
    await saveInvoice(randomUUID(), lines([itemA, 1]));
    await expect(ownerQuery(db, `select set_deleted('party', $1, true)`, [party])).rejects.toThrow(/in use/);
  });

  test('item in use cannot be deleted; unused item can', async () => {
    await saveInvoice(randomUUID(), lines([itemA, 1]));
    await expect(ownerQuery(db, `select set_deleted('item', $1, true)`, [itemA])).rejects.toThrow(/in use/);
    await ownerQuery(db, `select set_deleted('item', $1, true)`, [itemB]);
    expect((await db.query<{ d: boolean }>('select deleted_at is not null d from item where id = $1', [itemB])).rows[0].d).toBe(true);
  });

  test('unknown table is rejected', async () => {
    await expect(ownerQuery(db, `select set_deleted('audit_log', $1, true)`, [OWNER])).rejects.toThrow();
  });
});

describe('app payload builder against the real database', () => {
  test('buildDocPayload output with GST, freight, packing and discount is accepted', async () => {
    const { buildDocPayload, docInputSchema } = await import('../../src/lib/document');
    const { parse } = await import('../../src/lib/schemas');
    for (const pos of ['24', '27']) {
      const input = parse(docInputSchema, {
        id: randomUUID(), date: '2026-11-30', party_id: party, place_of_supply: pos,
        freight: '123.45', packing: '50', bill_discount: '77.77', notes: '',
        lines: [
          { item_id: itemA, description: 'SMPS', hsn: '8504', qty: '7', unit: 'pcs', rate: '333.33', discount_pct: '5', gst_rate: '18' },
          { item_id: itemB, description: 'PCB', hsn: '8534', qty: '2.5', unit: 'pcs', rate: '99.99', discount_pct: '0', gst_rate: '12' },
        ],
      });
      const { header, lines } = buildDocPayload(input, '24');
      const [row] = await ownerQuery<{ doc_no: string }>(db, 'select * from save_invoice($1, $2, $3)', [input.id, header, JSON.stringify(lines)]);
      expect(row.doc_no).toMatch(/^INV\/2026-27\/000[12]$/);
      const [inv] = (await db.query<{ total_paise: string }>('select total_paise from invoice where id = $1', [input.id])).rows;
      expect(Number(inv.total_paise)).toBe(header.total_paise);
    }
  });

  test('purchase payload with ITC flags and IGST is accepted', async () => {
    const { buildDocPayload, docInputSchema } = await import('../../src/lib/document');
    const { parse } = await import('../../src/lib/schemas');
    const input = parse(docInputSchema, {
      id: randomUUID(), date: '2026-11-30', party_id: party, place_of_supply: '27', supplier_bill_no: 'S-99',
      freight: '40', packing: '', bill_discount: '10', notes: '',
      lines: [
        { item_id: itemB, description: 'PCB', hsn: '8534', qty: '500', unit: 'pcs', rate: '12.34', discount_pct: '0', gst_rate: '18', itc_eligible: true },
        { item_id: itemA, description: 'Tools', hsn: '', qty: '1', unit: 'pcs', rate: '999', discount_pct: '0', gst_rate: '28', itc_eligible: false },
      ],
    });
    const { header, lines } = buildDocPayload(input, '24');
    await ownerQuery(db, 'select save_purchase($1, $2, $3)', [input.id, header, JSON.stringify(lines)]);
    expect((await db.query('select itc_eligible from purchase_line order by position')).rows).toEqual([{ itc_eligible: true }, { itc_eligible: false }]);
    expect(await stock(itemB)).toBe(500);
  });
});

describe('invoice payment due date', () => {
  const due = async (id: string) => (await ownerQuery<{ d: string | null }>(db, 'select due_date::text d from invoice where id = $1', [id]))[0].d;
  test('saved, changed on edit, and cleared', async () => {
    const id = randomUUID();
    const ls = lines([itemA, 1]);
    const save = (d: string | null) => ownerQuery(db, 'select * from save_invoice($1, $2, $3)', [id, { ...header(ls), due_date: d }, JSON.stringify(ls)]);
    await save('2026-12-30');
    expect(await due(id)).toBe('2026-12-30');
    await save('2027-01-15');
    expect(await due(id)).toBe('2027-01-15');
    await save(null);
    expect(await due(id)).toBeNull();
  });
  test('cannot be before the bill date', async () => {
    const ls = lines([itemA, 1]);
    await expect(ownerQuery(db, 'select * from save_invoice($1, $2, $3)', [randomUUID(), { ...header(ls), due_date: '2026-11-01' }, JSON.stringify(ls)]))
      .rejects.toThrow(/invoice_due_after_date/);
  });
});
