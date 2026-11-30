export type SaveResult<T = { id: string }> = { ok: true; data: T } | { ok: false; error: string };
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const LOCKED = 'This month is locked (GST filed). Unlock it in Settings to change it.';
const OFFLINE = 'No internet. Not saved — tap Retry.';
const UNKNOWN = 'Something went wrong. Not saved — tap Retry.';

/** Turn any error (Postgres, network, thrown) into one plain sentence for the owner. */
export function toSaveError(e: unknown): string {
  const message = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (!message) return UNKNOWN;
  if (message.includes('month locked')) return LOCKED;
  if (/failed to fetch|fetch failed|networkerror|network request failed/i.test(message)) return OFFLINE;
  return message;
}
