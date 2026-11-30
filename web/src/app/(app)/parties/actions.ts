'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { parse, partySchema, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function saveParty(args: { id: string | null; input: Record<string, string> }) {
  return attempt(async () => {
    const values = parse(partySchema, args.input);
    const supabase = await ownerSupabase();
    const row = args.id
      ? must(await supabase.from('party').update(values).eq('id', parse(uuid, args.id)).select('id').single())
      : must(await supabase.from('party').insert(values).select('id').single());
    revalidatePath('/parties');
    return { id: row.id as string };
  });
}

export async function deleteParty(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: 'party', p_id: parse(uuid, id), p_deleted: true }));
    revalidatePath('/parties');
    return { id };
  });
}
