'use server';

import { revalidatePath } from 'next/cache';
import { attempt, isAlreadySaved, maybe } from '@/lib/action';
import { expenseSchema, parse, paymentSchema, uuid } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

export async function savePayment(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(paymentSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('payment').insert(values);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/', 'layout');
    return { id: values.id };
  });
}

export async function saveExpense(input: Record<string, string>) {
  return attempt(async () => {
    const values = parse(expenseSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('expense').insert(values);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath('/expenses');
    return { id: values.id };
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
