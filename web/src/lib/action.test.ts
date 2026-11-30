import { expect, test } from 'vitest';
import { attempt, isAlreadySaved, maybe, must } from './action';

test('must returns data or throws the Supabase error', () => {
  expect(must({ data: 5, error: null })).toBe(5);
  expect(() => must({ data: null, error: { message: 'party is in use' } })).toThrow('party is in use');
  expect(() => must({ data: null, error: null })).toThrow('Not found');
  expect(maybe({ data: null, error: null })).toBeNull();
});

test('attempt wraps success and failure', async () => {
  expect(await attempt(async () => 1)).toEqual({ ok: true, data: 1 });
  expect(await attempt(async () => { throw new Error('month locked'); })).toEqual({
    ok: false,
    error: 'This month is locked (GST filed). Unlock it in Settings to change it.',
  });
});

test('isAlreadySaved: only a primary-key duplicate counts as already saved', () => {
  expect(isAlreadySaved({ code: '23505', message: 'duplicate key value violates unique constraint "payment_pkey"' })).toBe(true);
  expect(isAlreadySaved({ code: '23505', message: 'duplicate key value violates unique constraint "item_name_uq"' })).toBe(false);
  expect(isAlreadySaved(null)).toBe(false);
});
