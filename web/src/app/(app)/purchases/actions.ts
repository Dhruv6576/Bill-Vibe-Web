'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { buildDocPayload, docInputSchema } from '@/lib/document';
import { todayIST } from '@/lib/fy';
import { getShop } from '@/lib/queries';
import { parse, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function savePurchase(raw: unknown) {
  return attempt(async () => {
    const input = parse(docInputSchema, raw);
    const business = await getShop(input.shop_id);
    if (!business) throw new Error('Fill business details in Settings first');
    const { header, lines } = buildDocPayload(input, business.state_code);
    const supabase = await ownerSupabase();
    const id = must(await supabase.rpc('save_purchase', { p_id: input.id, p_header: header, p_lines: lines })) as string;
    maybe(await supabase.rpc('set_purchase_parcels', { p_purchase: id, p_dates: input.arrivals }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

async function setDeleted(id: string, deleted: boolean) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: 'purchase', p_id: parse(uuid, id), p_deleted: deleted }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function deletePurchase(id: string) {
  return setDeleted(id, true);
}

export async function restorePurchase(id: string) {
  return setDeleted(id, false);
}

/** Tick a parcel as arrived today, or untick it. */
async function setParcelArrived(id: string, arrived: boolean) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    must(await supabase.from('purchase_parcel').update({ arrived_on: arrived ? todayIST() : null }).eq('id', parse(uuid, id)).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function markParcelArrived(id: string) {
  return setParcelArrived(id, true);
}

export async function unmarkParcelArrived(id: string) {
  return setParcelArrived(id, false);
}
