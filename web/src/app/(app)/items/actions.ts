'use server';

import { revalidatePath } from 'next/cache';
import { attempt, isAlreadySaved, maybe } from '@/lib/action';
import { itemSchema, parse, stockEntrySchema, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

/** Create or edit. The form sends a stable id, so a retried create cannot make a duplicate. */
export async function saveItem(args: { id: string; input: Record<string, string> }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const values = parse(itemSchema, args.input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('item').upsert({ id, ...values }));
    revalidatePath('/items');
    return { id };
  });
}

export async function saveStockEntry(input: Record<string, string>) {
  return attempt(async () => {
    const entry = parse(stockEntrySchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('stock_movement').insert({ ...entry, source_kind: 'manual' });
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath(`/items/${entry.item_id}`);
    revalidatePath('/items');
    return { id: entry.id };
  });
}

export async function deleteItem(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: 'item', p_id: parse(uuid, id), p_deleted: true }));
    revalidatePath('/items');
    return { id };
  });
}
