'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { itemSchema, parse, stockEntrySchema, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function saveItem(args: { id: string | null; input: Record<string, string> }) {
  return attempt(async () => {
    const values = parse(itemSchema, args.input);
    const supabase = await ownerSupabase();
    const row = args.id
      ? must(await supabase.from('item').update(values).eq('id', parse(uuid, args.id)).select('id').single())
      : must(await supabase.from('item').insert(values).select('id').single());
    revalidatePath('/items');
    return { id: row.id as string };
  });
}

export async function saveStockEntry(input: Record<string, string>) {
  return attempt(async () => {
    const entry = parse(stockEntrySchema, input);
    const supabase = await ownerSupabase();
    const row = must(await supabase.from('stock_movement').insert({ ...entry, source_kind: 'manual' }).select('id').single());
    revalidatePath(`/items/${entry.item_id}`);
    revalidatePath('/items');
    return { id: row.id as string };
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
