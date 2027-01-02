import { expect, test } from 'vitest';
import { newDb } from './db';

// A stranger (role anon) may call only what works without a login; every table refuses. Also for things added later.
test('a stranger has no rights beyond the phone app calls', async () => {
  const db = await newDb();
  await db.exec('create table later_table (id int); create function later_fn() returns int language sql as $$ select 1 $$;');
  const names = async (sql: string) => (await db.query<{ n: string }>(sql)).rows.map((r) => r.n);
  expect(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v')
    and has_table_privilege('anon', oid, 'select, insert, update, delete, truncate, references, trigger')`)).toEqual([]);
  expect(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and
    case when relkind = 'S' then has_sequence_privilege('anon', oid, 'usage, select, update') else false end`)).toEqual([]);
  expect(await names(`select proname as n from pg_proc where pronamespace = 'public'::regnamespace
    and has_function_privilege('anon', oid, 'execute') order by 1`))
    .toEqual(['key_backup_open', 'key_pair', 'key_phone_lock_all', 'key_phone_open', 'key_phone_status']);
  expect(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'later_table' and not relrowsecurity`)).toEqual([]);
  expect(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v')
    and has_table_privilege('authenticated', oid, 'truncate')`)).toEqual([]);
  await db.close();
}, 60_000);
