import { beforeEach, expect, test } from 'vitest';
import { flushOutbox, offlineFirst, readOutbox } from './outbox';

// Node has no browser storage: a small stand-in.
beforeEach(() => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    window: new EventTarget(),
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
});

const describe = (i: Record<string, string>) => ({ title: i.note, amount: 100 });

test('online: saves straight away, nothing kept on the phone', async () => {
  const save = offlineFirst('expense', async (i) => ({ ok: true as const, data: { id: i.id } }), describe);
  expect(await save({ id: 'a', note: 'Tea' })).toEqual({ ok: true, data: { id: 'a' } });
  expect(readOutbox()).toEqual([]);
});

test('no internet: kept on the phone, then uploaded once, in order, when back online', async () => {
  const failing = async (): Promise<never> => { throw new TypeError('Failed to fetch'); };
  const save = offlineFirst('payment', failing, describe);
  expect(await save({ id: 'a', id2: 'b', note: 'First' })).toEqual({ ok: true, data: { queued: true, id: 'a', ids: ['a', 'b'] } });
  (navigator as { onLine: boolean }).onLine = false;
  await save({ id: 'c', note: 'Second' });
  expect(readOutbox().map((e) => [e.id, e.kind, e.title])).toEqual([['a', 'payment', 'First'], ['c', 'payment', 'Second']]);

  // Still no network: nothing removed.
  expect(await flushOutbox(failing)).toBe(0);
  expect(readOutbox()).toHaveLength(2);

  // Back: the first saves, the second is refused by the server and stays with the reason.
  const sent: string[] = [];
  const n = await flushOutbox(async (e) => { sent.push(e.id); return e.id === 'a' ? { ok: true, data: {} } : { ok: false, error: 'month locked' }; });
  expect(n).toBe(1);
  expect(sent).toEqual(['a', 'c']);
  expect(readOutbox().map((e) => [e.id, e.error])).toEqual([['c', 'month locked']]);
});

test('a real error (not the network) is not hidden in the queue', async () => {
  const save = offlineFirst('expense', async (): Promise<never> => { throw new Error('boom'); }, describe);
  await expect(save({ id: 'a', note: 'x' })).rejects.toThrow('boom');
  expect(readOutbox()).toEqual([]);
});
