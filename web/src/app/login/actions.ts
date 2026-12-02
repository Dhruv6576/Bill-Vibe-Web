'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LOCK_COOKIE, lockCookieOptions, makeLockToken } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';
import { toSaveError } from '@/lib/save';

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
  await supabase.rpc('reset_pin_failures');
  (await cookies()).set(LOCK_COOKIE, await makeLockToken(data.user.id), lockCookieOptions);
  redirect('/');
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  (await cookies()).delete(LOCK_COOKIE);
  redirect('/login');
}
