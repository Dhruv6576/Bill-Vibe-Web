import type { SaveResult } from './save';

// Entries saved on the phone while there is no internet: payments, expenses and cash sales.
// Each keeps the id made in the form, so sending it twice (answer lost on a bad line) still saves it once.
export type OutboxKind = 'payment' | 'expense' | 'cash_sale';
export type OutboxEntry = {
  id: string; kind: OutboxKind; input: Record<string, string>;
  title: string; amount: number; at: string; error?: string;
};
export type Queued = { queued?: true };

const KEY = 'munim-outbox';
const EVENT = 'munim-outbox';
export const EMPTY: OutboxEntry[] = [];

const raw = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const parse = (s: string | null): OutboxEntry[] => { try { const v = s ? JSON.parse(s) : []; return Array.isArray(v) ? v : []; } catch { return []; } };

export const readOutbox = () => parse(raw());

// Throws when the phone cannot store it: the caller must then say "not saved".
function write(list: OutboxEntry[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function addToOutbox(e: OutboxEntry) { write([...readOutbox().filter((x) => x.id !== e.id), e]); }
export function removeFromOutbox(id: string) { write(readOutbox().filter((x) => x.id !== id)); }
function markError(id: string, error: string) { write(readOutbox().map((x) => (x.id === id ? { ...x, error } : x))); }

// For useSyncExternalStore: same array until the stored text changes.
let lastRaw: string | null = null;
let lastVal = EMPTY;
export function outboxSnapshot(): OutboxEntry[] {
  const r = raw();
  if (r !== lastRaw) { lastRaw = r; lastVal = parse(r); }
  return lastVal;
}
export function subscribeOutbox(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

export function isNetworkError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return e instanceof TypeError || /failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(m);
}

/** Wrap a save action: with no internet, keep the entry on the phone instead of failing. */
export function offlineFirst<T>(
  kind: OutboxKind,
  action: (input: Record<string, string>) => Promise<SaveResult<T>>,
  describe: (input: Record<string, string>) => { title: string; amount: number },
) {
  return async (input: Record<string, string>): Promise<SaveResult<T & Queued>> => {
    const queue = (): SaveResult<T & Queued> => {
      try {
        addToOutbox({ id: input.id, kind, input, ...describe(input), at: new Date().toISOString() });
      } catch {
        return { ok: false, error: 'Phone storage is full. Not saved.' };
      }
      const ids = [input.id, input.id2].filter(Boolean);
      return { ok: true, data: { queued: true, id: input.id, ids } as unknown as T & Queued };
    };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
    try {
      return (await action(input)) as SaveResult<T & Queued>;
    } catch (e) {
      if (isNetworkError(e)) return queue();
      throw e;
    }
  };
}

async function send(e: OutboxEntry): Promise<SaveResult<unknown>> {
  const res = await fetch('/api/outbox', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: e.kind, input: e.input }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`); // locked or logged out: keep it, try again later
  return res.json();
}

let running: Promise<number> | null = null;
/** Upload waiting entries, oldest first. Stops at the first network problem. Returns how many were saved. */
export function flushOutbox(sender: (e: OutboxEntry) => Promise<SaveResult<unknown>> = send): Promise<number> {
  running ??= (async () => {
    let saved = 0;
    try {
      for (const e of readOutbox()) {
        let r: SaveResult<unknown>;
        try { r = await sender(e); } catch { break; }
        if (r.ok) { removeFromOutbox(e.id); saved++; } else markError(e.id, r.error);
      }
    } finally { running = null; }
    return saved;
  })();
  return running;
}
