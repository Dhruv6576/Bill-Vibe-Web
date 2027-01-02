import { expect, test } from 'vitest';
import { IDLE_MS, lockTokenFresh, makeLockToken, safeNext } from './lock';

const KEY = 'k'.repeat(40);
const SUB = 'ed1355cb-3c34-486d-9203-1b7bb78b74c5';

test('fresh token for the same user passes', async () => {
  const t = await makeLockToken(SUB, 1_000_000_000_000, KEY);
  expect(await lockTokenFresh(t, SUB, 1_000_000_000_000 + IDLE_MS - 1, KEY)).toBe(true);
});

test('10 minutes idle locks', async () => {
  const t = await makeLockToken(SUB, 1_000_000_000_000, KEY);
  expect(IDLE_MS).toBe(10 * 60 * 1000);
  expect(await lockTokenFresh(t, SUB, 1_000_000_000_000 + IDLE_MS, KEY)).toBe(false);
  // The password-reset proof keeps its own 15 minutes.
  expect(await lockTokenFresh(t, SUB, 1_000_000_000_000 + 14 * 60_000, KEY, 15 * 60_000)).toBe(true);
});

test('tampered time, other user, other key or junk all fail', async () => {
  const now = 1_000_000_000_000;
  const t = await makeLockToken(SUB, now, KEY);
  const [, sig] = t.split('.');
  expect(await lockTokenFresh(`${now + 5000}.${sig}`, SUB, now + 6000, KEY)).toBe(false);
  expect(await lockTokenFresh(t, '00000000-0000-0000-0000-000000000000', now, KEY)).toBe(false);
  expect(await lockTokenFresh(t, SUB, now, 'x'.repeat(40))).toBe(false);
  expect(await lockTokenFresh(undefined, SUB, now, KEY)).toBe(false);
  expect(await lockTokenFresh('abc', SUB, now, KEY)).toBe(false);
});

test('token from the future is refused', async () => {
  const t = await makeLockToken(SUB, 1_000_000_000_000 + 120_000, KEY);
  expect(await lockTokenFresh(t, SUB, 1_000_000_000_000, KEY)).toBe(false);
});

test('safeNext only allows local paths', () => {
  expect(safeNext('/invoices?month=all')).toBe('/invoices?month=all');
  expect(safeNext('//evil.com')).toBe('/');
  expect(safeNext('https://evil.com')).toBe('/');
  expect(safeNext('/lock')).toBe('/');
  expect(safeNext(null)).toBe('/');
});
