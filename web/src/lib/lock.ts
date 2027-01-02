// Idle lock: an httpOnly cookie holding "<last activity ms>.<HMAC>" bound to the user id.
// proxy.ts refreshes it on every request; after 10 minutes without one, pages redirect to /lock.
// Web Crypto only, so it runs in the proxy as well as in server actions.
export const LOCK_COOKIE = 'munim_active';
export const IDLE_MS = 10 * 60 * 1000;

function secret(): string {
  const s = process.env.LOCK_SECRET;
  if (!s || s.length < 32) throw new Error('LOCK_SECRET is not set (needs 32+ characters)');
  return s;
}

async function sign(msg: string, key = secret()): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
  return btoa(String.fromCharCode(...sig)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function makeLockToken(sub: string, now = Date.now(), key?: string): Promise<string> {
  return `${now}.${await sign(`${sub}.${now}`, key)}`;
}

/** True when the token is ours, for this user, and younger than maxAge (the idle time unless given). */
export async function lockTokenFresh(token: string | undefined, sub: string, now = Date.now(), key?: string, maxAge = IDLE_MS): Promise<boolean> {
  const m = /^(\d{10,16})\.([\w-]+)$/.exec(token ?? '');
  if (!m) return false;
  const ts = Number(m[1]);
  if (now - ts >= maxAge || ts > now + 60_000) return false;
  const expected = await sign(`${sub}.${ts}`, key);
  return expected.length === m[2].length && expected === m[2];
}

export const lockCookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 };

/** Only same-site paths are allowed as the page to return to after unlocking. */
export function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/lock') ? next : '/';
}
