// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { type SaveResult, toSaveError } from './save';
import { useSave } from './useSave';

describe('toSaveError', () => {
  test('month lock gets a plain explanation', () => {
    expect(toSaveError(new Error('month locked'))).toBe('This month is locked (GST filed). Unlock it in Settings to change it.');
    expect(toSaveError({ message: 'month locked' })).toBe('This month is locked (GST filed). Unlock it in Settings to change it.');
  });

  test('network failures say not saved', () => {
    expect(toSaveError(new TypeError('Failed to fetch'))).toBe('No internet. Not saved — tap Retry.');
    expect(toSaveError(new TypeError('fetch failed'))).toBe('No internet. Not saved — tap Retry.');
    expect(toSaveError(new TypeError('NetworkError when attempting to fetch resource.'))).toBe('No internet. Not saved — tap Retry.');
  });

  test('other errors pass their message through', () => {
    expect(toSaveError(new Error('party is in use'))).toBe('party is in use');
    expect(toSaveError('weird')).toBe('Something went wrong. Not saved — tap Retry.');
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('useSave', () => {
  test('saving then saved', async () => {
    const d = deferred<SaveResult<{ id: string }>>();
    const { result } = renderHook(() => useSave((_: number) => d.promise));
    let p!: Promise<SaveResult<{ id: string }>>;
    act(() => { p = result.current.run(1); });
    expect(result.current.state).toBe('saving');
    await act(async () => { d.resolve({ ok: true, data: { id: 'x' } }); await p; });
    expect(result.current.state).toBe('saved');
  });

  test('error result shows the message', async () => {
    const { result } = renderHook(() => useSave(async () => ({ ok: false as const, error: 'month locked' })));
    await act(async () => { await result.current.run(undefined); });
    expect(result.current.state).toBe('error');
    expect(result.current.error).toBe('This month is locked (GST filed). Unlock it in Settings to change it.');
  });

  test('a thrown action (network down) becomes an error, never silent', async () => {
    const { result } = renderHook(() => useSave(async () => { throw new TypeError('Failed to fetch'); }));
    let r!: SaveResult<unknown>;
    await act(async () => { r = await result.current.run(undefined); });
    expect(r).toEqual({ ok: false, error: 'No internet. Not saved — tap Retry.' });
    expect(result.current.state).toBe('error');
  });

  test('a second run while saving returns the same in-flight promise', async () => {
    const d = deferred<SaveResult>();
    let calls = 0;
    const { result } = renderHook(() => useSave(() => { calls++; return d.promise; }));
    let a!: Promise<SaveResult>;
    let b!: Promise<SaveResult>;
    act(() => { a = result.current.run(undefined); b = result.current.run(undefined); });
    expect(a).toBe(b);
    expect(calls).toBe(1);
    await act(async () => { d.resolve({ ok: true, data: { id: 'x' } }); await a; });
  });

  test('retry resends the last input', async () => {
    const seen: number[] = [];
    let fail = true;
    const { result } = renderHook(() => useSave(async (n: number) => { seen.push(n); return fail ? { ok: false as const, error: 'x' } : { ok: true as const, data: { id: 'y' } }; }));
    await act(async () => { await result.current.run(7); });
    fail = false;
    await act(async () => { await result.current.retry(); });
    expect(seen).toEqual([7, 7]);
    expect(result.current.state).toBe('saved');
  });
});
