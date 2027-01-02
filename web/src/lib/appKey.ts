import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from './supabase/server';

// App key: with it on, a PIN, password or fingerprint opens shop 1 only. After a tap in the owner's phone app
// within the last minute it opens both shops. The database enforces this (migrations 0029 and 0030);
// these helpers only ask it.
type Supa = Awaited<ReturnType<typeof createServerSupabase>>;
export type Gate = { enabled: boolean; approved: boolean; all_shops: boolean };
const OFF: Gate = { enabled: false, approved: true, all_shops: true };
const UNREACHABLE = 'Cannot reach the server. Check the internet and try again.';

/** Null when the server cannot be reached. */
export async function keyGate(supabase: Supa): Promise<Gate | null> {
  const { data, error } = await supabase.rpc('key_gate');
  // PGRST202: the database does not have the app key yet. 'not allowed': not an owner, the app says so itself.
  if (error) return error.code === 'PGRST202' || error.message === 'not allowed' ? OFF : null;
  return data as Gate;
}

/** What this login sees: 'off' (no app key), 'both' or 'one' (shop 1 only). Asked once per request. */
export const shopMode = cache(async (): Promise<'off' | 'both' | 'one'> => {
  const gate = await keyGate(await createServerSupabase());
  return !gate?.enabled ? 'off' : gate.all_shops ? 'both' : 'one';
});

/**
 * After the PIN, password or fingerprint was right: uses a waiting tap (both shops), or opens shop 1.
 * `home`: both shops were open until now, so the page he was on may not exist for him any more.
 */
export async function enter(supabase: Supa): Promise<{ error: string } | { error: null; home: boolean }> {
  const { data, error } = await supabase.rpc('key_use', { p_device: deviceName((await headers()).get('user-agent') ?? '') });
  if (error) return error.code === 'PGRST202' || error.message === 'not allowed' ? { error: null, home: false } : { error: UNREACHABLE };
  if (data === 'ended') redirect('/lock/end');
  return { error: null, home: data === 'dropped' };
}

/** "Chrome on Windows", shown in the phone app. */
export function deviceName(ua: string): string {
  const browser = /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown device';
  return `${browser} on ${system}`;
}
