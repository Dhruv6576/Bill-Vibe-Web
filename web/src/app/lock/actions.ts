'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LOCK_COOKIE, lockCookieOptions, makeLockToken, safeNext } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';

async function unlockAndGo(sub: string, next: unknown): Promise<never> {
  (await cookies()).set(LOCK_COOKIE, await makeLockToken(sub), lockCookieOptions);
  redirect(safeNext(next));
}

async function forceLogout(reason: string): Promise<never> {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  (await cookies()).delete(LOCK_COOKIE);
  redirect(`/login?reason=${reason}`);
}

export async function unlockWithPin(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect('/login');
  const { data: result, error } = await supabase.rpc('check_pin', { p_pin: String(form.get('pin') ?? '') });
  if (error) return 'Cannot reach the server. Check the internet and try again.';
  if (result === 'ok') return unlockAndGo(sub, form.get('next'));
  if (result === 'locked_out') return forceLogout('pin');
  if (result === 'no_pin') redirect(`/lock?next=${encodeURIComponent(safeNext(form.get('next')))}`);
  return 'Wrong PIN. Try again.';
}

export async function unlockWithPassword(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  if (!email) redirect('/login');
  const { data: signed, error } = await supabase.auth.signInWithPassword({ email, password: String(form.get('password') ?? '') });
  if (error) return error.message === 'Invalid login credentials' ? 'Wrong password.' : 'Cannot reach the server. Check the internet and try again.';
  await supabase.rpc('reset_pin_failures');
  return unlockAndGo(signed.user.id, form.get('next'));
}

export async function lockedLogout() {
  return forceLogout('out');
}
