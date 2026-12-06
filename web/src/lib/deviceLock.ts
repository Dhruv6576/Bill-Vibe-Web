// Offline unlock, kept on this phone. With no internet the server cannot check the PIN, so after each
// successful online unlock the phone keeps a slow hash of the PIN (PBKDF2) and the fingerprint key ids.
// This only stops a casual look: someone with the phone and developer tools can get past it.
import { bufferToBase64URLString, startAuthentication } from '@simplewebauthn/browser';

const PIN_KEY = 'munim-offline-pin';
const PENDING = 'munim-offline-pin-pending';
const FP_KEY = 'munim-offline-fp';
const ROUNDS = 150_000;

type PinCheck = { salt: string; hash: string };
type FpKey = { id: string; transports?: string[] };

const b64 = (b: ArrayBuffer | Uint8Array) => bufferToBase64URLString(b instanceof Uint8Array ? (b.slice().buffer as ArrayBuffer) : b);
const get = <T>(store: Storage, k: string): T | null => { try { const v = store.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const put = (store: Storage, k: string, v: unknown) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: offline unlock stays off */ } };

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt.slice().buffer as ArrayBuffer, iterations: ROUNDS }, key, 256);
  return b64(bits);
}

export async function makePinCheck(pin: string): Promise<PinCheck> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await derive(pin, salt) };
}

/** Settings: the PIN was just set or changed online. */
export async function rememberPin(pin: string) { put(localStorage, PIN_KEY, await makePinCheck(pin)); }

/** Lock screen: keep the typed PIN's hash aside; it becomes the offline PIN only if the server accepts it. */
export async function stashPin(pin: string) { put(sessionStorage, PENDING, await makePinCheck(pin)); }
export function dropStashedPin() { try { sessionStorage.removeItem(PENDING); } catch { /* nothing kept */ } }
/** Called inside the app (so the unlock worked): the stashed PIN becomes the offline PIN. */
export function keepStashedPin() {
  const p = get<PinCheck>(sessionStorage, PENDING);
  if (p) { put(localStorage, PIN_KEY, p); dropStashedPin(); }
}

export async function pinMatches(pin: string): Promise<boolean> {
  const c = get<PinCheck>(localStorage, PIN_KEY);
  if (!c) return false;
  const salt = Uint8Array.from(atob(c.salt.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0));
  return (await derive(pin, salt)) === c.hash;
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
