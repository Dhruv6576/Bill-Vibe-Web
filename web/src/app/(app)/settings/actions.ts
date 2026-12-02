'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { monthEnd } from '@/lib/month';
import { businessSchema, parse, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function saveBusiness(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(businessSchema, input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('business_settings').upsert({ id: 1, ...values }));
    revalidatePath('/', 'layout');
    return { id: '1' };
  });
}

const MAX_BYTES = 1024 * 1024;
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' };

export async function uploadAsset(form: FormData) {
  return attempt(async () => {
    const kind = form.get('kind');
    const file = form.get('file');
    if (kind !== 'logo' && kind !== 'signature') throw new Error('Unknown image type');
    if (!(file instanceof File) || file.size === 0) throw new Error('Choose an image');
    if (!TYPES[file.type]) throw new Error('Use a PNG or JPG image');
    if (file.size > MAX_BYTES) throw new Error('Image must be under 1 MB');

    const supabase = await ownerSupabase();
    const exists = maybe(await supabase.from('business_settings').select('id').maybeSingle());
    if (!exists) throw new Error('Save business details first');

    const path = `${kind}.${TYPES[file.type]}`;
    must(await supabase.storage.from('assets').upload(path, file, { upsert: true, contentType: file.type }));
    maybe(await supabase.from('business_settings').update({ [`${kind}_path`]: path }).eq('id', 1));
    revalidatePath('/settings');
    return { path };
  });
}

/** GST filed up to this month: invoices/purchases on or before its last day can no longer change. null = unlock. */
export async function setLockedMonth(month: string | null) {
  return attempt(async () => {
    const lockedUntil = month ? monthEnd(month) : null;
    const supabase = await ownerSupabase();
    maybe(await supabase.from('business_settings').update({ locked_until: lockedUntil }).eq('id', 1));
    revalidatePath('/settings');
    return { id: '1' };
  });
}

type Restorable = 'party' | 'item' | 'payment' | 'expense' | 'purchase';
async function restore(table: Restorable, id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: table, p_id: parse(uuid, id), p_deleted: false }));
    revalidatePath('/', 'layout');
    return { id };
  });
}
export async function restoreParty(id: string) { return restore('party', id); }
export async function restoreItem(id: string) { return restore('item', id); }
export async function restorePayment(id: string) { return restore('payment', id); }
export async function restoreExpense(id: string) { return restore('expense', id); }

export async function setAppPin(input: { current: string; pin: string }) {
  return attempt(async () => {
    if (!/^\d{4}$/.test(input.pin)) throw new Error('PIN must be 4 digits');
    const supabase = await ownerSupabase();
    const { error } = await supabase.rpc('set_pin', { p_old: input.current || null, p_new: input.pin });
    if (error) throw new Error(error.message === 'current PIN is wrong' ? 'Current PIN is wrong' : error.message);
    revalidatePath('/settings');
    return { id: 'pin' };
  });
}
