// Loads one month of data for reports (server only; RLS applies).
import { must } from '@/lib/action';
import { monthRange } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import type { ReportData } from './sheets';

type Party = { name: string; gstin: string | null };

export async function loadReportData(month: string): Promise<ReportData> {
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const [invoices, purchases, expenses, items, stock] = await Promise.all([
    supabase.from('invoice').select('*, party:party_id(name, gstin), lines:invoice_line(*)').gte('date', from).lt('date', to).order('date').order('seq')
      .then((r) => must(r) as (Record<string, unknown> & { party: Party })[]),
    supabase.from('purchase').select('*, party:party_id(name, gstin), lines:purchase_line(*)').gte('date', from).lt('date', to).order('date')
      .then((r) => must(r) as (Record<string, unknown> & { party: Party; deleted_at: string | null })[]),
    supabase.from('expense').select('date, category, mode, amount_paise, note').is('deleted_at', null).gte('date', from).lt('date', to).order('date')
      .then((r) => must(r) as ReportData['expenses']),
    supabase.from('item').select('id, name, kind, unit, purchase_rate_paise').is('deleted_at', null).order('name')
      .then((r) => must(r) as { id: string; name: string; kind: string; unit: string; purchase_rate_paise: number }[]),
    supabase.from('item_stock').select('item_id, qty').then((r) => must(r) as { item_id: string; qty: number }[]),
  ]);
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));

  return {
    invoices: invoices.map((i) => ({ ...i, party_name: i.party.name, party_gstin: i.party.gstin })) as unknown as ReportData['invoices'],
    purchases: purchases.map((p) => ({ ...p, party_name: p.party.name, party_gstin: p.party.gstin, deleted: !!p.deleted_at })) as unknown as ReportData['purchases'],
    expenses,
    stock: items.map((i) => ({ ...i, qty: qty.get(i.id) ?? 0 })),
  };
}
