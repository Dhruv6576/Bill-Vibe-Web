'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { monthEnd } from '@/lib/month';
import { businessSchema, parse, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

const shopOf = (v: unknown) => (String(v) === '2' ? 2 : 1);

/** Saves one shop's details (shop 1 = Shree Hari, 2 = H&D SMPS). */
export async function saveBusiness(input: Record<string, string>) {
  return attempt(async () => {
    const shop = shopOf(input.shop);
    const values = parse(businessSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('business_settings').upsert({ id: shop, ...values });
    if (error) throw new Error(/prefix_uq/.test(error.message) ? 'The two shops need different invoice prefixes' : error.message);
    revalidatePath('/', 'layout');
    return { id: String(shop) };
  });
}

const MAX_BYTES = 1024 * 1024;
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' };

export async function uploadAsset(form: FormData) {
  return attempt(async () => {
    const kind = form.get('kind');
    const file = form.get('file');
    const shop = shopOf(form.get('shop'));
    if (kind !== 'logo' && kind !== 'signature') throw new Error('Unknown image type');
    if (!(file instanceof File) || file.size === 0) throw new Error('Choose an image');
    if (!TYPES[file.type]) throw new Error('Use a PNG or JPG image');
    if (file.size > MAX_BYTES) throw new Error('Image must be under 1 MB');

    const supabase = await ownerSupabase();
    const exists = maybe(await supabase.from('business_settings').select('id').eq('id', shop).maybeSingle());
    if (!exists) throw new Error('Save business details first');

    // Each book's images live in its own folder (storage rules allow only the caller's book).
    const book = maybe(await supabase.rpc('current_book')) as string | null;
    if (!book) throw new Error('Please log in again.');
    const path = `${book}/${kind}${shop === 1 ? '' : `-${shop}`}.${TYPES[file.type]}`;
    must(await supabase.storage.from('assets').upload(path, file, { upsert: true, contentType: file.type }));
    maybe(await supabase.from('business_settings').update({ [`${kind}_path`]: path }).eq('id', shop));
    revalidatePath('/', 'layout');
    return { path };
  });
}

/** GST filed up to this month: invoices/purchases on or before its last day can no longer change. null = unlock. */
export async function setLockedMonth(month: string | null) {
  return attempt(async () => {
    const lockedUntil = month ? monthEnd(month) : null;
    const supabase = await ownerSupabase();
    maybe(await supabase.from('business_settings').update({ locked_until: lockedUntil }).eq('id', 1));
    revalidatePath('/', 'layout');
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
    revalidatePath('/', 'layout');
    return { id: 'pin' };
  });
}

/** Forgot the PIN: the account password replaces the old PIN. */
export async function resetPinWithPassword(input: { password: string; pin: string }) {
  return attempt(async () => {
    if (!/^\d{4}$/.test(input.pin)) throw new Error('PIN must be 4 digits');
    const supabase = await ownerSupabase();
    const { data } = await supabase.auth.getClaims();
    const email = data?.claims?.email as string | undefined;
    if (!email) throw new Error('Please log in again.');
    // App key: signing in makes a new session; this approved one passes its approval on, or he would be thrown out.
    const { data: handover } = await supabase.rpc('key_handover_make');
    // Signing in again proves the password and gives a fresh session the database accepts for this.
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: input.password });
    if (signInError) throw new Error(signInError.message === 'Invalid login credentials' ? 'Wrong password' : signInError.message);
    if (handover) maybe(await supabase.rpc('key_handover_take', { p_token: handover }));
    const { error } = await supabase.rpc('reset_pin', { p_new: input.pin });
    if (error) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: 'pin' };
  });
}
