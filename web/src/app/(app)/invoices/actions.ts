'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { buildDocPayload, docInputSchema } from '@/lib/document';
import { getShop } from '@/lib/queries';
import { parse, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function saveInvoice(raw: unknown) {
  return attempt(async () => {
    const input = parse(docInputSchema, raw);
    const business = await getShop(input.shop_id);
    if (!business) throw new Error('Fill business details in Settings first');
    const { header, lines } = buildDocPayload(input, business.state_code, !business.gst_registered);
    const supabase = await ownerSupabase();
    const rows = must(await supabase.rpc('save_invoice', { p_id: input.id, p_header: header, p_lines: lines })) as { id: string; doc_no: string }[];
    revalidatePath('/', 'layout');
    return { id: rows[0].id, docNo: rows[0].doc_no };
  });
}

async function setStatus(fn: 'cancel_invoice' | 'restore_invoice', id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc(fn, { p_id: parse(uuid, id) }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function cancelInvoice(id: string) {
  return setStatus('cancel_invoice', id);
}

export async function restoreInvoice(id: string) {
  return setStatus('restore_invoice', id);
}
