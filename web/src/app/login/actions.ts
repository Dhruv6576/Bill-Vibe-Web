'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { k } from '@/lib/i18n';
import { LOCK_COOKIE, lockCookieOptions, lockTokenFresh, makeLockToken } from '@/lib/lock';
import { enter } from '@/lib/appKey';
import { createServerSupabase } from '@/lib/supabase/server';
import { toSaveError } from '@/lib/save';

/** Set by /login/reset/callback: proves this session came from a password-reset email in the last 15 minutes. */
const RESET_COOKIE = 'munim_reset';

export async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email') ?? ''),
    password: String(form.get('password') ?? ''),
  });
  if (error) {
    if (error.message === 'Invalid login credentials') return 'Wrong email or password.';
    return toSaveError(error).startsWith('No internet') ? 'Cannot reach the server. Check the internet and try again.' : error.message;
  }
  // App key on: opens both shops after a tap, otherwise shop 1.
  const r = await enter(supabase);
  if (r.error !== null) return r.error;
  await supabase.rpc('reset_pin_failures');
  (await cookies()).set(LOCK_COOKIE, await makeLockToken(data.user.id), lockCookieOptions);
  redirect('/');
}

/** Phone not at hand: a printed code counts as a tap, for 3 minutes. */
export async function openWithBackupCode(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc('key_backup_open', { p_code: String(form.get('code') ?? '') });
  if (error) return 'Cannot reach the server. Check the internet and try again.';
  return data ? 'ok' : k('Wrong code, or it was already used.');
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  (await cookies()).delete(LOCK_COOKIE);
  redirect('/login');
}

/** Emails a reset link. Same answer whether or not the email has an account, so nobody can probe for owners. */
export async function sendReset(_prev: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get('email') ?? '').trim();
  if (!email) return 'Enter your email.';
  const origin = (await headers()).get('origin') ?? '';
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/login/reset/callback` });
  if (error?.status === 429) return 'Too many emails sent. Wait an hour and try again.';
  return 'sent';
}

/** Sets the new password, only for a session that came from the reset email (not a locked or stolen session). */
export async function setNewPassword(_prev: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get('password') ?? '');
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password !== String(form.get('confirm') ?? '')) return 'The two passwords do not match.';
  const supabase = await createServerSupabase();
  const jar = await cookies();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await lockTokenFresh(jar.get(RESET_COOKIE)?.value, data.user.id, Date.now(), undefined, 15 * 60 * 1000))) return 'The reset link has expired. Ask for a new one.';
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return error.message;
  const r = await enter(supabase);
  if (r.error !== null) return r.error;
  await supabase.rpc('reset_pin_failures');
  jar.delete(RESET_COOKIE);
  jar.set(LOCK_COOKIE, await makeLockToken(data.user.id), lockCookieOptions);
  redirect('/');
}
