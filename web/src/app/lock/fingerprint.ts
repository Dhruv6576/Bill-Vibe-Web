'use server';

import {
  type AuthenticationResponseJSON, generateAuthenticationOptions, generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON, verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { enter } from '@/lib/appKey';
import { attempt, maybe } from '@/lib/action';
import { LOCK_COOKIE, lockCookieOptions, makeLockToken, safeNext } from '@/lib/lock';
import type { SaveResult } from '@/lib/save';
import { createServerSupabase } from '@/lib/supabase/server';

// Fingerprint unlock (WebAuthn). The phone's sensor signs a one-time challenge; the server checks that
// signature against the public key saved when fingerprint was turned on. A wrong finger never signs.
const CHALLENGE = 'munim_wa';
type Key = { id: string; public_key: string; counter: number; transports: string[] };

async function site() {
  const h = await headers();
  const origin = h.get('origin');
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!origin || !host || new URL(origin).host !== host) throw new Error('Open the app from its own address.');
  return { origin, rpID: new URL(origin).hostname };
}

async function owner() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect('/login');
  return { supabase, sub };
}

async function keys(supabase: Awaited<ReturnType<typeof createServerSupabase>>): Promise<Key[]> {
  return (maybe(await supabase.rpc('passkey_list')) ?? []) as Key[];
}

async function keepChallenge(challenge: string) {
  (await cookies()).set(CHALLENGE, challenge, { ...lockCookieOptions, maxAge: 300 });
}
async function takeChallenge(): Promise<string> {
  const jar = await cookies();
  const c = jar.get(CHALLENGE)?.value;
  jar.delete(CHALLENGE);
  if (!c) throw new Error('Took too long. Try again.');
  return c;
}

/** Settings: start turning on fingerprint for this phone. */
export async function fingerprintSetupOptions(): Promise<SaveResult<PublicKeyCredentialCreationOptionsJSON>> {
  return attempt(async () => {
    const { supabase, sub } = await owner();
    const { rpID } = await site();
    const options = await generateRegistrationOptions({
      rpName: 'Munim', rpID, userName: 'Munim owner', userID: new TextEncoder().encode(sub), attestationType: 'none',
      excludeCredentials: (await keys(supabase)).map((k) => ({ id: k.id, transports: k.transports as never })),
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    });
    await keepChallenge(options.challenge);
    return options;
  });
}

/** Settings: save this phone's fingerprint key. */
export async function fingerprintSetup(response: RegistrationResponseJSON, device: string): Promise<SaveResult<{ id: string }>> {
  return attempt(async () => {
    const { supabase } = await owner();
    const { origin, rpID } = await site();
    const v = await verifyRegistrationResponse({ response, expectedChallenge: await takeChallenge(), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified) throw new Error('Fingerprint was not saved. Try again.');
    const c = v.registrationInfo.credential;
    maybe(await supabase.rpc('passkey_add', {
      p_id: c.id, p_public_key: isoBase64URL.fromBuffer(c.publicKey), p_counter: c.counter, p_transports: c.transports ?? [], p_device: device,
    }));
    return { id: c.id };
  });
}

/** Settings: turn fingerprint off on every phone. */
export async function fingerprintRemoveAll(): Promise<SaveResult<{ id: string }>> {
  return attempt(async () => {
    const { supabase } = await owner();
    maybe(await supabase.rpc('passkey_remove_all'));
    return { id: 'all' };
  });
}

/** Lock screen: a fresh challenge for the phone to sign. */
export async function fingerprintUnlockOptions(): Promise<SaveResult<PublicKeyCredentialRequestOptionsJSON>> {
  return attempt(async () => {
    const { supabase } = await owner();
    const { rpID } = await site();
    const list = await keys(supabase);
    if (!list.length) throw new Error('Fingerprint is not turned on.');
    const options = await generateAuthenticationOptions({
      rpID, userVerification: 'required', allowCredentials: list.map((k) => ({ id: k.id, transports: k.transports as never })),
    });
    await keepChallenge(options.challenge);
    return options;
  });
}

/** Lock screen: check the signed challenge; on success unlock and say which page to go back to. */
export async function unlockWithFingerprint(response: AuthenticationResponseJSON, next: string): Promise<{ error: string } | { go: string }> {
  const { supabase, sub } = await owner();
  try {
    const { origin, rpID } = await site();
    const key = (await keys(supabase)).find((k) => k.id === response.id);
    if (!key) return { error: 'This phone\'s fingerprint is not turned on. Use your PIN.' };
    const v = await verifyAuthenticationResponse({
      response, expectedChallenge: await takeChallenge(), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: key.id, publicKey: isoBase64URL.toBuffer(key.public_key), counter: Number(key.counter), transports: key.transports as never },
    });
    if (!v.verified) return { error: 'Fingerprint not accepted. Use your PIN.' };
    maybe(await supabase.rpc('passkey_used', { p_id: key.id, p_counter: v.authenticationInfo.newCounter }));
  } catch (e) {
    return { error: e instanceof Error && /Took too long|own address/.test(e.message) ? e.message : 'Fingerprint not accepted. Use your PIN.' };
  }
  const r = await enter(supabase);
  if (r.error !== null) return { error: r.error };
  (await cookies()).set(LOCK_COOKIE, await makeLockToken(sub), lockCookieOptions);
  return { go: r.home ? '/' : safeNext(next) };
}
