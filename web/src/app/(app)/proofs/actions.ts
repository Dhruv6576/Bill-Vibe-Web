'use server';

import { revalidatePath } from 'next/cache';
import { attempt, maybe, must } from '@/lib/action';
import { isProofKind, PROOF_MAX_BYTES, type ProofKind, proofPath } from '@/lib/proofs';
import { ownerSupabase } from '@/lib/supabase/server';
import { uuid } from '@/lib/schemas';

type Supa = Awaited<ReturnType<typeof ownerSupabase>>;
export type Proof = { id: string; url: string; created_at: string };

/** Date and a name for the entry, used in the file name. Also proves the entry exists in this book. */
async function describe(supabase: Supa, kind: ProofKind, id: string): Promise<{ date: string; label: string }> {
  const one = async (table: string, cols: string) => maybe(await supabase.from(table).select(cols).eq('id', id).maybeSingle()) as Record<string, unknown> | null;
  const row = kind === 'expense' ? await one('expense', 'date, category')
    : kind === 'cash_sale' ? await one('cash_sale', 'date, note')
    : kind === 'worker_payment' ? await one('worker_payment', 'date, worker:worker_id(name)')
    : await one(kind, 'date, party:party_id(name)');
  if (!row) throw new Error('Entry not found');
  const named = (row.party ?? row.worker) as { name?: string } | null;
  return { date: String(row.date), label: named?.name ?? String(row.category ?? (row.note || 'Cash sale')) };
}

export async function listProofs(kind: string, id: string): Promise<Proof[]> {
  if (!isProofKind(kind) || !uuid.safeParse(id).success) return [];
  const supabase = await ownerSupabase();
  const rows = must(await supabase.from('attachment').select('id, path, created_at').eq('kind', kind).eq('source_id', id)
    .is('deleted_at', null).order('created_at')) as { id: string; path: string; created_at: string }[];
  if (!rows.length) return [];
  const { data } = await supabase.storage.from('assets').createSignedUrls(rows.map((r) => r.path), 3600);
  return rows.map((r, i) => ({ id: r.id, created_at: r.created_at, url: data?.[i]?.signedUrl ?? '' })).filter((p) => p.url);
}

export async function addProof(form: FormData) {
  return attempt(async () => {
    const kind = form.get('kind');
    const id = String(form.get('id') ?? '');
    const file = form.get('file');
    if (!isProofKind(kind) || !uuid.safeParse(id).success) throw new Error('Unknown entry');
    if (!(file instanceof File) || file.size === 0) throw new Error('Choose a photo');
    if (file.type !== 'image/jpeg') throw new Error('Use a photo (JPG)');
    if (file.size > PROOF_MAX_BYTES) throw new Error('Photo must be under 1 MB');

    const supabase = await ownerSupabase();
    const book = maybe(await supabase.rpc('current_book')) as string | null;
    if (!book) throw new Error('Please log in again.');
    const { date, label } = await describe(supabase, kind, id);
    const path = proofPath(book, date, label, kind, crypto.randomUUID());
    must(await supabase.storage.from('assets').upload(path, file, { contentType: 'image/jpeg' }));
    must(await supabase.from('attachment').insert({ kind, source_id: id, path, size_bytes: file.size }).select('id').single());
    revalidatePath('/', 'layout');
    return { path };
  });
}

/** Hides the photo. The file and the row stay, so it can be brought back from the change history. */
export async function removeProof(id: string) {
  return attempt(async () => {
    if (!uuid.safeParse(id).success) throw new Error('Unknown photo');
    const supabase = await ownerSupabase();
    must(await supabase.from('attachment').update({ deleted_at: new Date().toISOString() }).eq('id', id).select('id').single());
    revalidatePath('/', 'layout');
    return { id };
  });
}
