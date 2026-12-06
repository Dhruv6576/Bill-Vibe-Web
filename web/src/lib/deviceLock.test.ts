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

test('a PIN typed on the lock screen counts only after the server accepts it', async () => {
  await stashPin('1111');
  dropStashedPin(); // server said wrong
  keepStashedPin();
  expect(hasOfflinePin()).toBe(false);
  await stashPin('2222');
  keepStashedPin(); // reached the app: it was right
  expect(await pinMatches('2222')).toBe(true);
});
