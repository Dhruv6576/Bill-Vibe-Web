import { beforeEach, expect, test } from 'vitest';
import { dropStashedPin, hasOfflinePin, keepStashedPin, pinMatches, rememberPin, stashPin } from './deviceLock';

// Node has no browser storage: small stand-ins.
const fake = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; };
beforeEach(() => { Object.assign(globalThis, { localStorage: fake(), sessionStorage: fake() }); });

test('offline PIN: only the right PIN matches, and nothing matches before one is kept', async () => {
  expect(await pinMatches('1234')).toBe(false);
  await rememberPin('4821');
  expect(hasOfflinePin()).toBe(true);
  expect(await pinMatches('4821')).toBe(true);
  expect(await pinMatches('4822')).toBe(false);
  expect(localStorage.getItem('munim-offline-pin')).not.toContain('4821');
});

test('a PIN check made by the older, slower version still works', async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('7777'), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  localStorage.setItem('munim-offline-pin', JSON.stringify({ salt: b64(salt), hash: b64(bits) }));
  expect(await pinMatches('7777')).toBe(true);
  expect(await pinMatches('7778')).toBe(false);
});

test('a PIN typed on the lock screen counts only after the server accepts it', async () => {
  stashPin('1111');
  dropStashedPin(); // server said wrong
  await keepStashedPin();
  expect(hasOfflinePin()).toBe(false);
  stashPin('2222');
  await keepStashedPin(); // reached the app: it was right
  expect(await pinMatches('2222')).toBe(true);
});
