'use server';

import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { toSaveError } from '@/lib/save';

export async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email') ?? ''),
    password: String(form.get('password') ?? ''),
  });
  if (error) {
    if (error.message === 'Invalid login credentials') return 'Wrong email or password.';
    return toSaveError(error).startsWith('No internet') ? 'Cannot reach the server. Check the internet and try again.' : error.message;
  }
  redirect('/');
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect('/login');
}
