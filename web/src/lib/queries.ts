// Read helpers for server components. RLS decides what the user may see.
import { must } from './action';
import { createServerSupabase } from './supabase/server';
import type { Business } from './types';

export async function getBusiness(): Promise<Business | null> {
  const supabase = await createServerSupabase();
  return must(await supabase.from('business_settings').select('*').maybeSingle()) as Business | null;
}

export async function signedAssetUrl(path: string | null | undefined): Promise<string | undefined> {
  if (!path) return undefined;
  const supabase = await createServerSupabase();
  const { data } = await supabase.storage.from('assets').createSignedUrl(path, 3600);
  return data?.signedUrl;
}
