import { afterEach, beforeEach, expect, test } from 'vitest';
import { type DB, as, newDb, ownerQuery, STRANGER } from './db';

let db: DB;
let worker: string;
beforeEach(async () => {
  db = await newDb();
  await db.query(`insert into business_settings (id, name, state_code, invoice_prefix) values (1, 'Shree Hari', '24', 'SHE'), (2, 'H&D', '24', 'HD')`);
  [{ id: worker }] = await ownerQuery<{ id: string }>(db, `insert into worker (name, monthly_salary_paise, joined_on) values ('Ramesh', 1500000, '2026-12-01') returning id`);
});
afterEach(async () => { await db.close(); });

test('one exception per day; setting it again replaces it', async () => {
  await ownerQuery(db, `insert into worker_day (worker_id, date, kind) values ($1, '2026-12-03', 'absent')`, [worker]);
  await ownerQuery(db, `insert into worker_day (worker_id, date, kind, hours) values ($1, '2026-12-03', 'short', 3)
    on conflict (worker_id, date) do update set kind = excluded.kind, hours = excluded.hours`, [worker]);
  expect(await ownerQuery(db, `select kind, hours::float h from worker_day`)).toEqual([{ kind: 'short', h: 3 }]);
});

test('hours only with short or overtime', async () => {
  await expect(ownerQuery(db, `insert into worker_day (worker_id, date, kind) values ($1, '2026-12-04', 'short')`, [worker])).rejects.toThrow();
  await expect(ownerQuery(db, `insert into worker_day (worker_id, date, kind, hours) values ($1, '2026-12-04', 'absent', 2)`, [worker])).rejects.toThrow();
});

test('payments and the audit trail; strangers see nothing', async () => {
  await ownerQuery(db, `insert into worker_payment (worker_id, date, month, kind, amount_paise, mode) values ($1, '2026-12-05', '2026-12', 'advance', 300000, 'cash')`, [worker]);
  expect(Number((await db.query<{ n: string }>(`select count(*) n from audit_log where table_name like 'worker%'`)).rows[0].n)).toBe(2);
  expect((await ownerQuery<{ shop_id: number }>(db, 'select shop_id from worker_payment'))[0].shop_id).toBe(2); // H&D unless chosen
  const seen = await as(db, STRANGER, async (tx) => (await tx.query('select * from worker')).rows);
  expect(seen).toEqual([]);
});
