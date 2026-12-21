'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe } from '@/lib/action';
import { parse, partySchema, uuid } from '@/lib/schemas';
import { isValidGstin } from '@/lib/states';
import { ownerSupabase } from '@/lib/supabase/server';

/** Create or edit. The form sends a stable id, so a retried create cannot make a duplicate. */
export async function saveParty(args: { id: string; input: Record<string, string> }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const values = parse(partySchema, args.input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('party').upsert({ id, ...values }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function deleteParty(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: 'party', p_id: parse(uuid, id), p_deleted: true }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

export type GstinInfo = { gstin: string; legalName: string; tradeName: string | null; status: string; address: string; pincode: string | null; stateCode: string; registered: string | null };

const SANDBOX = '00AAAAA0000A1ZT'; // gstinapi.in test number: sample record, no credit spent
const GST_ERRORS: Record<number, string> = {
  400: 'This GSTIN is not valid.', 401: 'GST lookup key is wrong. Check GST_API_KEY in Vercel.', 402: 'GST lookup credits are used up. Fill the details by hand or buy credits.',
  403: 'GST lookup account is switched off.', 404: 'No business is registered with this GSTIN.', 429: 'Too many lookups. Wait a minute and try again.', 502: 'GST service is busy. Try again in a minute.',
};

/** Name, address and status for a GSTIN from gstinapi.in (1 credit per found number). The key stays on the server. */
export async function lookupGstin(input: string) {
  return attempt(async (): Promise<GstinInfo> => {
    await ownerSupabase(); // owner only
    const gstin = input.trim().toUpperCase();
    if (gstin !== SANDBOX && !isValidGstin(gstin)) throw new Error('This GSTIN is not valid. Check the 15 characters.');
    const key = process.env.GST_API_KEY;
    if (!key) throw new Error('GST lookup is not set up yet (GST_API_KEY missing in Vercel).');
    let res: Response;
    try {
      res = await fetch(`https://www.gstinapi.in/v1/gstin/${gstin}`, { headers: { 'x-api-key': key }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
    } catch {
      throw new Error('Could not reach the GST service. Check the internet and try again.');
    }
    const body = await res.json().catch(() => null) as { success?: boolean; error?: string; data?: Record<string, unknown> } | null;
    if (!res.ok || !body?.success || !body.data) throw new Error(GST_ERRORS[res.status] ?? body?.error ?? `GST lookup failed (${res.status}).`);
    const d = body.data as { legal_name?: string; trade_name?: string | null; status?: string; address?: string; pincode?: string | null; state_code?: string; registration_date?: string | null };
    const pin = d.pincode ?? null;
    const addr = (d.address ?? '').trim();
    return {
      gstin, legalName: d.legal_name ?? '', tradeName: d.trade_name || null, status: d.status ?? '',
      address: pin && !addr.includes(pin) ? `${addr}${addr ? ' - ' : ''}${pin}` : addr,
      pincode: pin, stateCode: d.state_code || gstin.slice(0, 2), registered: d.registration_date ?? null,
    };
  });
}
