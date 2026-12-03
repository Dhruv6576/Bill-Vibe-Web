'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { buildDocPayload, docInputSchema } from '@/lib/document';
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
