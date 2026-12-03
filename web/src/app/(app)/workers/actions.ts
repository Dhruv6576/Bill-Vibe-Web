'use server';

import { revalidatePath } from 'next/cache';
import { attempt, isAlreadySaved, maybe } from '@/lib/action';
import { parse, uuid, workerDaySchema, workerPaymentSchema, workerSchema } from '@/lib/schemas';
import { ownerSupabase } from '@/lib/supabase/server';

/** Add or edit a worker. The form sends a stable id, so a retried add cannot make a duplicate. */
export async function saveWorker(args: { id: string; input: Record<string, string> }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const values = parse(workerSchema, args.input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker').upsert({ id, ...values }));
    revalidatePath('/workers', 'layout');
    return { id };
  });
}

/** Mark one day (absent, half day, left early, overtime, paid leave, or back to present). */
export async function setWorkerDay(input: Record<string, string>) {
  return attempt(async () => {
    const d = parse(workerDaySchema, input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker_day').upsert(d, { onConflict: 'worker_id,date' }));
    revalidatePath(`/workers/${d.worker_id}`);
    revalidatePath('/workers');
    return { id: d.date };
  });
}

/** Advance (upaad) or salary payment. */
export async function saveWorkerPayment(input: Record<string, string>) {
  return attempt(async () => {
    const p = parse(workerPaymentSchema, input);
    const supabase = await ownerSupabase();
    const { error } = await supabase.from('worker_payment').insert(p);
    if (error && !isAlreadySaved(error)) throw new Error(error.message);
    revalidatePath(`/workers/${p.worker_id}`);
    revalidatePath('/workers');
    return { id: p.id };
  });
}

export async function deleteWorkerPayment(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker_payment').update({ deleted_at: new Date().toISOString() }).eq('id', parse(uuid, id)));
    revalidatePath('/workers', 'layout');
    return { id };
  });
}
