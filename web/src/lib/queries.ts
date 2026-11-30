// Read helpers for server components. RLS decides what the user may see.
import { maybe, must } from './action';
import { withRunningBalance } from './register';
import { createServerSupabase } from './supabase/server';
import type { Business } from './types';

export async function getBusiness(): Promise<Business | null> {
  const supabase = await createServerSupabase();
  return maybe(await supabase.from('business_settings').select('*').maybeSingle()) as Business | null;
}

export async function signedAssetUrl(path: string | null | undefined): Promise<string | undefined> {
  if (!path) return undefined;
  const supabase = await createServerSupabase();
  const { data } = await supabase.storage.from('assets').createSignedUrl(path, 3600);
  return data?.signedUrl;
}

export type LedgerRow = {
  date: string; kind: 'invoice' | 'purchase' | 'payment_in' | 'payment_out'; source_id: string; ref: string;
  debit_paise: number; credit_paise: number; created_at: string; balance: number;
};

/** Party ledger with running balance (positive = they owe us). Opening balance comes first. */
export async function getPartyLedger(partyId: string, opening: number): Promise<LedgerRow[]> {
  const supabase = await createServerSupabase();
  const rows = (must(await supabase.from('party_ledger').select('*').eq('party_id', partyId).neq('kind', 'opening')) as Omit<LedgerRow, 'balance'>[]);
  return withRunningBalance(rows.map((r) => ({ ...r, qty: Number(r.debit_paise) - Number(r.credit_paise) })), opening);
}
