import { type SaveResult, toSaveError } from './save';

type Res<T> = { data: T; error: { message: string } | null };

/** A retried insert whose first attempt already landed (same client-generated id). */
export function isAlreadySaved(error: { code?: string; message: string } | null): boolean {
  return !!error && error.code === '23505' && /_pkey"/.test(error.message);
}

/** Unwrap a Supabase response, throwing its error (or "not found" for no data) so `attempt` can report it. */
export function must<T>(r: Res<T>): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  if (r.data == null) throw new Error('Not found');
  return r.data;
}

/** Like `must`, but no data is fine (use with maybeSingle). */
export function maybe<T>(r: Res<T>): T | null {
  if (r.error) throw new Error(r.error.message);
  return r.data ?? null;
}

/** Run a server action body; any throw becomes { ok: false, error } in plain words. Never swallows. */
export async function attempt<T>(fn: () => Promise<T>): Promise<SaveResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: toSaveError(e) };
  }
}
