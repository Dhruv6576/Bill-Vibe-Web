'use server';

import { ownerSupabase } from '@/lib/supabase/server';

export type SearchHit = { kind: 'invoice' | 'party' | 'item'; id: string; title: string; sub: string };

/** Quick search for the Ctrl+K box: invoices (number or party), parties (name, phone, GSTIN), items (name, HSN). */
export async function searchAll(raw: string): Promise<SearchHit[]> {
  const q = raw.trim().replace(/[%,()]/g, ' ').slice(0, 60);
  if (q.length < 2) return [];
  const supabase = await ownerSupabase();
  const like = `%${q}%`;
  const [parties, items, invByNo] = await Promise.all([
    supabase.from('party').select('id, name, phone, gstin').is('deleted_at', null)
      .or(`name.ilike.${like},phone.ilike.${like},gstin.ilike.${like}`).order('name').limit(6),
    supabase.from('item').select('id, name, hsn, unit').is('deleted_at', null).or(`name.ilike.${like},hsn.ilike.${like}`).order('name').limit(6),
    supabase.from('invoice').select('id, doc_no, date, total_paise, party:party_id(name)').ilike('doc_no', like).order('date', { ascending: false }).limit(6),
  ]);
  const partyIds = (parties.data ?? []).map((p) => p.id);
  const invByParty = partyIds.length
    ? await supabase.from('invoice').select('id, doc_no, date, total_paise, party:party_id(name)').in('party_id', partyIds).order('date', { ascending: false }).limit(6)
    : { data: [] };

  const rupees = (p: number) => `₹${(Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const seen = new Set<string>();
  const invoices = [...(invByNo.data ?? []), ...(invByParty.data ?? [])].filter((i) => !seen.has(i.id) && seen.add(i.id)).slice(0, 6);
  return [
    ...invoices.map((i) => ({ kind: 'invoice' as const, id: i.id, title: i.doc_no, sub: `${(i.party as unknown as { name: string }).name}, ${rupees(i.total_paise)}` })),
    ...(parties.data ?? []).map((p) => ({ kind: 'party' as const, id: p.id, title: p.name, sub: [p.phone, p.gstin].filter(Boolean).join(', ') || 'No phone or GSTIN' })),
    ...(items.data ?? []).map((i) => ({ kind: 'item' as const, id: i.id, title: i.name, sub: i.hsn ? `HSN ${i.hsn}` : i.unit })),
  ];
}
