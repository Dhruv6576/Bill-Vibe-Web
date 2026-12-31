// Read helpers for server components. RLS decides what the user may see.
import { cache } from 'react';
import { maybe, must } from './action';
import { withRunningBalance } from './register';
import { createServerSupabase } from './supabase/server';
import type { Parcels } from './parcels';
import { type Incoming, liveParcels } from './incoming';
import type { Business, Item, Party } from './types';

/** Shop 1 (Shree Hari, GST). Holds the month lock. */
export async function getBusiness(): Promise<Business | null> {
  return (await getShops()).find((s) => s.id === 1) ?? null;
}

/** Both shops: 1 = Shree Hari (GST), 2 = H&D SMPS (no GST). Cached for one request. */
export const getShops = cache(async (): Promise<Business[]> => {
  const supabase = await createServerSupabase();
  return must(await supabase.from('business_settings').select('*').order('id')) as Business[];
});

export async function getShop(id: number | null | undefined): Promise<Business | null> {
  return (await getShops()).find((s) => s.id === (id ?? 1)) ?? null;
}

export async function signedAssetUrl(path: string | null | undefined): Promise<string | undefined> {
  if (!path) return undefined;
  const supabase = await createServerSupabase();
  const { data } = await supabase.storage.from('assets').createSignedUrl(path, 3600);
  return data?.signedUrl;
}

export type LedgerRow = {
  date: string; kind: 'invoice' | 'purchase' | 'payment_in' | 'payment_out' | 'replacement'; source_id: string; ref: string; shop_id: number;
  debit_paise: number; credit_paise: number; created_at: string; balance: number;
  /** Bills only: "SMPS 12V × 10 pcs, ..." */
  items?: string | null;
};

/** Party ledger with running balance (positive = they owe us). Opening balance comes first. */
/** A party's entries with running balance; `shop` limits it to one shop's book. */
export async function getPartyLedger(partyId: string, opening: number, shop?: number): Promise<LedgerRow[]> {
  const supabase = await createServerSupabase();
  let query = supabase.from('party_ledger').select('*').eq('party_id', partyId).neq('kind', 'opening');
  if (shop) query = query.eq('shop_id', shop);
  const rows = (must(await query) as Omit<LedgerRow, 'balance'>[]);
  // Same day and same save time: bills before the payments against them (the sort below is stable).
  const billsFirst = [...rows].sort((a, b) => Number(b.kind === 'invoice' || b.kind === 'purchase') - Number(a.kind === 'invoice' || a.kind === 'purchase'));
  return withRunningBalance(billsFirst.map((r) => ({ ...r, qty: Number(r.debit_paise) - Number(r.credit_paise) })), opening);
}

export type ItemWithStock = Item & { stock: number };

export type DocImages = Record<number, { logo?: string; signature?: string }>;

/** Everything the invoice/purchase form needs. */
export async function getDocFormData(mode: 'invoice' | 'purchase') {
  const supabase = await createServerSupabase();
  const [shops, parties, items, stock] = await Promise.all([
    getShops(),
    supabase.from('party').select('*').is('deleted_at', null).in('kind', [mode === 'invoice' ? 'customer' : 'supplier', 'both']).order('name')
      .then((r) => must(r) as Party[]),
    supabase.from('item').select('*').is('deleted_at', null).order('name').then((r) => must(r) as Item[]),
    supabase.from('item_stock').select('item_id, qty').then((r) => must(r) as { item_id: string; qty: number }[]),
  ]);
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));
  // Logo and signature for the live invoice preview, per shop.
  const images: DocImages = Object.fromEntries(await Promise.all(shops.map(async (s) =>
    [s.id, { logo: await signedAssetUrl(s.logo_path), signature: await signedAssetUrl(s.signature_path) }] as const)));
  return { business: shops.find((s) => s.id === 1) ?? null, shops, images, parties: await withBalances(parties), items: items.map((i): ItemWithStock => ({ ...i, stock: qty.get(i.id) ?? 0 })), lastRates: await getLastRates(mode) };
}

/** Last rate given to each party for each item, keyed "partyId:itemId" (party price list). */
export type LastRates = Record<string, { rate_paise: number; discount_pct: number; date: string }>;

// ponytail: reads every line once per form open; fine for a few thousand lines a year, move to a SQL view if it gets slow.
export async function getLastRates(mode: 'invoice' | 'purchase'): Promise<LastRates> {
  const supabase = await createServerSupabase();
  const page = async (at: number) => (mode === 'invoice'
    ? must(await supabase.from('invoice_line').select('item_id, rate_paise, discount_pct, doc:invoice_id!inner(party_id, date, status)').eq('doc.status', 'active').order('id').range(at, at + 999))
    : must(await supabase.from('purchase_line').select('item_id, rate_paise, discount_pct, doc:purchase_id!inner(party_id, date, deleted_at)').is('doc.deleted_at', null).order('id').range(at, at + 999))) as unknown[];
  // The server gives at most 1000 rows per read.
  const rows: unknown[] = [];
  for (let at = 0; ; at += 1000) { const p = await page(at); rows.push(...p); if (p.length < 1000) break; }
  const out: LastRates = {};
  for (const r of rows as unknown as { item_id: string; rate_paise: number; discount_pct: number; doc: { party_id: string; date: string } }[]) {
    const k = `${r.doc.party_id}:${r.item_id}`;
    if (!out[k] || out[k].date < r.doc.date) out[k] = { rate_paise: Number(r.rate_paise), discount_pct: Number(r.discount_pct), date: r.doc.date };
  }
  return out;
}

export type DocLineRow = {
  item_id: string; description: string; hsn: string | null; qty: number; unit: string; rate_paise: number;
  discount_pct: number; gst_rate: number; taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number;
  itc_eligible?: boolean;
};
export type DocRow = {
  id: string; shop_id?: number; created_at?: string; date: string; party_id: string; inter_state: boolean; place_of_supply?: string; doc_no?: string;
  supplier_bill_no?: string | null; status?: 'active' | 'cancelled'; deleted_at?: string | null;
  freight_paise: number; packing_paise: number; bill_discount_paise: number; taxable_paise: number;
  cgst_paise: number; sgst_paise: number; igst_paise: number; round_off_paise: number; total_paise: number; notes: string | null;
  show_amounts?: boolean; show_bank?: boolean; parcels?: Parcels | null;
  /** Invoices only: running number within the shop and financial year. */
  seq?: number;
  /** Invoices only: the day the money should be in. */
  due_date?: string | null;
  /** Purchases only: parcels on the way and when each should arrive. */
  incoming?: Incoming[];
  party: Party; lines: DocLineRow[];
};

export async function getDocument(table: 'invoice' | 'purchase', id: string): Promise<DocRow | null> {
  const supabase = await createServerSupabase();
  const lineTable = `${table}_line`;
  const extra = table === 'purchase' ? ', incoming:purchase_parcel(id, position, expected_date, arrived_on, deleted_at)' : '';
  const row = maybe(await supabase.from(table).select(`*, party:party_id(*), lines:${lineTable}(*)${extra}`).eq('id', id).maybeSingle()) as DocRow | null;
  if (row?.incoming) row.incoming = liveParcels(row.incoming);
  if (row) row.lines.sort((a, b) => (a as unknown as { position: number }).position - (b as unknown as { position: number }).position);
  return row;
}

/** Every row of a table, 1000 at a time (the API caps a single request at 1000 rows). */
export async function fetchAll(table: string): Promise<Record<string, unknown>[]> {
  const supabase = await createServerSupabase();
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const page = must(await supabase.from(table).select('*').order('id').range(from, from + 999)) as Record<string, unknown>[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

/** How many proof photos each entry has (entries with none are left out). */
export async function proofCounts(kind: string, ids: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!ids.length) return counts;
  const supabase = await createServerSupabase();
  const rows = must(await supabase.from('attachment').select('source_id').eq('kind', kind).in('source_id', ids).is('deleted_at', null)) as { source_id: string }[];
  for (const r of rows) counts.set(r.source_id, (counts.get(r.source_id) ?? 0) + 1);
  return counts;
}

/** Adds each party's balance (both shops) for the party search lists. */
export async function withBalances<P extends Party>(parties: P[]): Promise<P[]> {
  if (!parties.length) return parties;
  const supabase = await createServerSupabase();
  const rows = must(await supabase.from('party_balance').select('party_id, balance_paise')) as { party_id: string; balance_paise: number }[];
  const bal = new Map(rows.map((r) => [r.party_id, Number(r.balance_paise)]));
  return parties.map((p) => ({ ...p, balance_paise: bal.get(p.id) ?? 0 }));
}
