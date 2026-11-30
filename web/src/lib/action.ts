import { type SaveResult, toSaveError } from './save';

/** Unwrap a Supabase response, throwing its error so `attempt` can report it. */
export function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** Run a server action body; any throw becomes { ok: false, error } in plain words. Never swallows. */
export async function attempt<T>(fn: () => Promise<T>): Promise<SaveResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: toSaveError(e) };
  }
}
