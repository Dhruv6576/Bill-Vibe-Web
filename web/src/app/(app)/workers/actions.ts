'use server';

import { revalidatePath } from 'next/cache';
import { attempt, isAlreadySaved, maybe } from '@/lib/action';
import { isoDate, parse, uuid, workerDaySchema, workerPaymentSchema, workerSchema } from '@/lib/schemas';
import { todayIST } from '@/lib/fy';
import { settlement, type Worker, type WorkerDay, type WorkerPayment } from '@/lib/salary';
import { ownerSupabase } from '@/lib/supabase/server';

/** Add or edit a worker. The form sends a stable id, so a retried add cannot make a duplicate. */
export async function saveWorker(args: { id: string; input: Record<string, string> }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const values = parse(workerSchema, args.input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker').upsert({ id, ...values }));
    revalidatePath('/', 'layout');
    return { id };
  });
}

/** Mark one day (absent, half day, left early, overtime, paid leave, or back to present). */
export async function setWorkerDay(input: Record<string, string>) {
  return attempt(async () => {
    const d = parse(workerDaySchema, input);
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker_day').upsert(d, { onConflict: 'worker_id,date' }));
    revalidatePath('/', 'layout');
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
    revalidatePath('/', 'layout');
    return { id: p.id };
  });
}

export async function deleteWorkerPayment(id: string) {
  return attempt(async () => {
    const supabase = await ownerSupabase();
    maybe(await supabase.from('worker_payment').update({ deleted_at: new Date().toISOString() }).eq('id', parse(uuid, id)));
    revalidatePath('/', 'layout');
    return { id };
  });
}

/** He has gone: from the day after `date` no day is paid. What he earned until then stays to pay. */
export async function markWorkerLeft(args: { id: string; date: string }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const date = parse(isoDate, args.date);
    const supabase = await ownerSupabase();
    const w = maybe(await supabase.from('worker').select('joined_on').eq('id', id).maybeSingle()) as { joined_on: string } | null;
    if (!w) throw new Error('Worker not found');
    if (date < w.joined_on) throw new Error('Leaving date must be after joining');
    maybe(await supabase.from('worker').update({ left_on: date }).eq('id', id));
    revalidatePath('/', 'layout');
    return { id };
  });
}

/** He came back on `date`: days count again from then; the days he was away stay unpaid (shown as Left). */
export async function undoWorkerLeft(args: { id: string; date: string }) {
  return attempt(async () => {
    const id = parse(uuid, args.id);
    const date = parse(isoDate, args.date);
    const supabase = await ownerSupabase();
    const w = maybe(await supabase.from('worker').select('left_on, away').eq('id', id).maybeSingle()) as { left_on: string | null; away: { left: string; back: string }[] | null } | null;
    if (!w?.left_on) throw new Error('He has not left');
    if (date <= w.left_on) throw new Error('Coming back must be after his last working day');
    maybe(await supabase.from('worker').update({ left_on: null, away: [...(w.away ?? []), { left: w.left_on, back: date }] }).eq('id', id));
    revalidatePath('/', 'layout');
    return { id };
  });
}

/** Settled and gone: hide the worker (soft delete). Only when nothing is left to pay either way. */
export async function removeWorker(id: string) {
  return attempt(async () => {
    const wid = parse(uuid, id);
    const supabase = await ownerSupabase();
    const [w, days, pays] = await Promise.all([
      supabase.from('worker').select('*').eq('id', wid).maybeSingle().then((r) => maybe(r) as Worker | null),
      supabase.from('worker_day').select('date, kind, hours').eq('worker_id', wid).then((r) => (maybe(r) ?? []) as WorkerDay[]),
      supabase.from('worker_payment').select('date, month, kind, amount_paise').eq('worker_id', wid).is('deleted_at', null).then((r) => (maybe(r) ?? []) as WorkerPayment[]),
    ]);
    if (!w) throw new Error('Worker not found');
    if (!w.left_on) throw new Error('Mark that he left first');
    const owed = settlement(w, days, pays, todayIST());
    if (owed !== 0) throw new Error(owed > 0 ? `Pay the ₹${owed / 100} still due first` : `He has ₹${-owed / 100} extra advance; settle it first`);
    maybe(await supabase.from('worker').update({ deleted_at: new Date().toISOString() }).eq('id', wid));
    revalidatePath('/', 'layout');
    return { id };
  });
}
