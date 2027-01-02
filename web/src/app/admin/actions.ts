'use server';

import { redirect } from 'next/navigation';
import type { SaveResult } from '@/lib/save';
import { createServerSupabase } from '@/lib/supabase/server';

const UNREACHABLE = 'Cannot reach the server. Check the internet and try again.';
const ERRORS: Record<string, string> = {
  'last phone': 'This is the only phone. Turn the app lock off first.',
  'at most 5 phones': 'At most 5 phones. Remove one first.',
  'no phone': 'Connect a phone first.',
  'not tested': 'Do the test tap first.',
  'no codes': 'Make the backup codes first.',
};

export async function adminSignIn(_prev: string | null, form: FormData): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email: String(form.get('email') ?? ''), password: String(form.get('password') ?? '') });
  if (error) return error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.status ? error.message : UNREACHABLE;
  const { data, error: failed } = await supabase.rpc('admin_enter');
  if (failed || !data) {
    await supabase.auth.signOut({ scope: 'local' });
    return failed ? UNREACHABLE : 'Wrong email or password.'; // a shop login: do not say that the password was right
  }
  redirect('/');
}

export async function adminSignOut() {
  const supabase = await createServerSupabase();
  await supabase.rpc('admin_leave');
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/login');
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<SaveResult<{ value: T }>> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc(fn, args);
  if (error?.message === 'log in again') redirect('/login?reason=idle');
  if (error) return { ok: false, error: ERRORS[error.message] ?? (error.code ? error.message : UNREACHABLE) };
  return { ok: true, data: { value: data as T } };
}
export async function pairStart(book: string) { return call<string>('admin_pair_start', { p_book: book }); }
export async function phoneRemove(book: string, id: string) { return call<null>('admin_phone_remove', { p_book: book, p_id: id }); }
export async function codesNew(book: string) { return call<string[]>('admin_codes_new', { p_book: book }); }
export async function keyTest(book: string) { return call<boolean>('admin_key_test', { p_book: book }); }
export async function keyEnable(book: string, on: boolean) { return call<null>('admin_key_enable', { p_book: book, p_on: on }); }
export async function lockAll(book: string) { return call<null>('admin_lock_all', { p_book: book }); }
