// Test harness: real Postgres (PGlite, in-process) with a minimal stand-in for
// Supabase's auth schema and roles, so migrations and RLS run unchanged.
import { PGlite, type PGliteInterface, type Transaction } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export type DB = PGliteInterface;
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const OWNER = '00000000-0000-0000-0000-0000000000aa';
export const STRANGER = '00000000-0000-0000-0000-0000000000bb';

const SUPABASE_STANDIN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create table auth.users (id uuid primary key, email text);
  create table auth.sessions (id uuid primary key, user_id uuid);
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;

const migrationsDir = path.resolve(__dirname, '../migrations');

let base: Promise<PGlite> | undefined;

async function build(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_STANDIN);
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql') && !f.includes('storage')).sort()) {
    await db.exec(readFileSync(path.join(migrationsDir, f), 'utf8'));
  }
  await db.query(`insert into auth.users (id, email) values ($1, 'owner@test'), ($2, 'stranger@test')`, [OWNER, STRANGER]);
  await db.query(`insert into app_owner (user_id) values ($1)`, [OWNER]);
  return db;
}

/** A fresh database with all migrations applied and the owner registered. Close it after the test. */
export async function newDb(): Promise<DB> {
  base ??= build();
  return (await base).clone();
}

/** Run `fn` inside a transaction as the given Supabase user (role `authenticated`). Rolls back on error. */
export async function as<T>(db: DB, uid: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; set local request.jwt.claims = '{"sub":"${uid}"}'`);
    return fn(tx);
  });
}

/** Shorthand: run one query as the owner and return its rows. */
export async function ownerQuery<R = Record<string, unknown>>(db: DB, sql: string, params: unknown[] = []): Promise<R[]> {
  return as(db, OWNER, async (tx) => (await tx.query<R>(sql, params)).rows);
}
