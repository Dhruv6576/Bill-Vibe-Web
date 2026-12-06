// Offline unlock, kept on this phone. With no internet the server cannot check the PIN, so after each
// successful online unlock the phone keeps a slow hash of the PIN (PBKDF2) and the fingerprint key ids.
// This only stops a casual look: someone with the phone and developer tools can get past it.
import { bufferToBase64URLString, startAuthentication } from '@simplewebauthn/browser';

const PIN_KEY = 'munim-offline-pin';
const FP_KEY = 'munim-offline-fp';
// Kept light so unlocking feels instant on a phone. A 4-digit PIN cannot be made strong by hashing anyway.
const ROUNDS = 50_000;

/** `rounds` missing = an older check made with 150,000 rounds. */
type PinCheck = { salt: string; hash: string; rounds?: number };
type FpKey = { id: string; transports?: string[] };

const b64 = (b: ArrayBuffer | Uint8Array) => bufferToBase64URLString(b instanceof Uint8Array ? (b.slice().buffer as ArrayBuffer) : b);
const get = <T>(store: Storage, k: string): T | null => { try { const v = store.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const put = (store: Storage, k: string, v: unknown) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: offline unlock stays off */ } };

async function derive(pin: string, salt: Uint8Array, rounds = ROUNDS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt.slice().buffer as ArrayBuffer, iterations: rounds }, key, 256);
  return b64(bits);
}

export async function makePinCheck(pin: string): Promise<PinCheck> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await derive(pin, salt), rounds: ROUNDS };
}

/** Settings: the PIN was just set or changed online. */
export async function rememberPin(pin: string) { put(localStorage, PIN_KEY, await makePinCheck(pin)); }

// The PIN typed on the lock screen, held in memory only (never stored as typed). Unlocking moves to the app
// without reloading the page, so it is still here when the app opens; the slow hashing happens then,
// after the app is already on screen, not before the PIN is sent.
let pending: string | null = null;
/** Lock screen: remember the typed PIN; it becomes the offline PIN only if the server accepts it. Instant. */
export function stashPin(pin: string) { pending = pin; }
export function dropStashedPin() { pending = null; }
/** Called inside the app (so the unlock worked): the typed PIN becomes the offline PIN. */
export async function keepStashedPin() {
  const p = pending;
  pending = null;
  if (p) await rememberPin(p);
}

export async function pinMatches(pin: string): Promise<boolean> {
  const c = get<PinCheck>(localStorage, PIN_KEY);
  if (!c) return false;
  const salt = Uint8Array.from(atob(c.salt.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0));
  return (await derive(pin, salt, c.rounds ?? 150_000)) === c.hash;
}

export const hasOfflinePin = () => !!get<PinCheck>(localStorage, PIN_KEY);
export const offlineFingerprints = () => get<FpKey[]>(localStorage, FP_KEY) ?? [];
export function rememberFingerprint(k: FpKey) { put(localStorage, FP_KEY, [...offlineFingerprints().filter((x) => x.id !== k.id), k]); }
export function forgetFingerprints() { try { localStorage.removeItem(FP_KEY); } catch { /* nothing kept */ } }

/** Offline: ask the phone's sensor. True only when the phone confirms the owner's finger (or its own screen lock). */
export async function fingerprintOffline(): Promise<boolean> {
  const allow = offlineFingerprints();
  if (!allow.length) return false;
  try {
    await startAuthentication({ optionsJSON: {
      challenge: b64(crypto.getRandomValues(new Uint8Array(32))), rpId: location.hostname, userVerification: 'required', timeout: 60_000,
      allowCredentials: allow.map((k) => ({ id: k.id, type: 'public-key', transports: k.transports as never })),
    } });
    return true;
  } catch {
    return false;
  }
}
