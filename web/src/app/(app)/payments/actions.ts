'use server';

import { revalidatePath } from 'next/cache';
import { attempt, isAlreadySaved, maybe, must } from '@/lib/action';
import { cashSaleSchema, expenseSchema, parse, paymentSplitSchema, replacementSchema, transferSchema, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function savePayment(input: Record<string, string>) {
  return attempt(async () => {
    const rows = parse(paymentSplitSchema, input);
    const supabase = await ownerSupabase();
    // One insert: both shop rows land together or not at all.
    const { error } = await supabase.from('payment').insert(rows);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: rows[0].id, ids: rows.map((r) => r.id) };
  });
}

export async function saveTransfer(input: Record<string, string>) {
  return attempt(async () => {
    const t = parse(transferSchema, input);
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('save_transfer', {
      p_id: t.id, p_date: t.date, p_from: t.from_party_id, p_to: t.to_party_id, p_amount_paise: t.amount_paise, p_reference: t.reference ?? '', p_shop: t.shop_id, p_note: t.note ?? '',
    }));
    revalidatePath('/', 'layout');
    // The proof photo goes on the "received from Party 1" row.
    const row = maybe(await supabase.from('payment').select('id').eq('transfer_id', t.id).eq('direction', 'in').maybeSingle()) as { id: string } | null;
    return { id: t.id, paymentId: row?.id ?? null };
  });
}

export async function saveExpense(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(expenseSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('expense').insert(values);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: values.id };
  });
}

/** Edit a saved expense: same fields as a new one. */
export async function updateExpense(input: Record<string, string>) {
  return attempt(async () => {
    const { id, ...values } = parse(expenseSchema, input);
    const supabase = await ownerSupabase();
    must(await supabase.from('expense').update(values).eq('id', id).is('deleted_at', null).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function saveCashSale(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(cashSaleSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('cash_sale').insert(values);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: values.id };
  });
}

export async function deleteCashSale(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    must(await supabase.from('cash_sale').update({ deleted_at: new Date().toISOString() }).eq('id', parse(uuid, id)).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}

async function softDelete(table: 'payment' | 'expense', id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.rpc('set_deleted', { p_table: table, p_id: parse(uuid, id), p_deleted: true }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function deletePayment(id: string) {
  return softDelete('payment', id);
}

export async function deleteExpense(id: string) {
  return softDelete('expense', id);
}

export async function saveReplacement(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(replacementSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('replacement').insert(values);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: values.id };
  });
}

export async function updateReplacement(input: Record<string, string>) {
  return attempt(async () => {
    const { id, ...values } = parse(replacementSchema, input);
    const supabase = await ownerSupabase();
    must(await supabase.from('replacement').update(values).eq('id', id).is('deleted_at', null).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}

export async function deleteReplacement(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    must(await supabase.from('replacement').update({ deleted_at: new Date().toISOString() }).eq('id', parse(uuid, id)).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}
