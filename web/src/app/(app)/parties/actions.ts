'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe } from '@/lib/action';
import { parse, partySchema, uuid } from '@/lib/schemas';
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
