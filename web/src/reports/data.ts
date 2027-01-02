// Loads one month of data for reports (server only; RLS applies).
import { must } from '@/lib/action';
import { monthRange } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { getShops } from '@/lib/queries';
import type { ReportData } from './sheets';

type Party = { name: string; gstin: string | null };

export async function loadReportData(month: string): Promise<ReportData> {
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const [invoices, purchases, expenses, items, stock, shops, workerPays] = await Promise.all([
    supabase.from('invoice').select('*, party:party_id(name, gstin), lines:invoice_line(*)').gte('date', from).lt('date', to).order('date').order('seq')
      .then((r) => must(r) as (Record<string, unknown> & { party: Party })[]),
    supabase.from('purchase').select('*, party:party_id(name, gstin), lines:purchase_line(*)').gte('date', from).lt('date', to).order('date')
      .then((r) => must(r) as (Record<string, unknown> & { party: Party; deleted_at: string | null })[]),
    supabase.from('expense').select('shop_id, date, category, mode, amount_paise, note').is('deleted_at', null).gte('date', from).lt('date', to).order('date')
      .then((r) => must(r) as ReportData['expenses']),
    supabase.from('item').select('id, name, kind, unit, purchase_rate_paise').is('deleted_at', null).order('name')
      .then((r) => must(r) as { id: string; name: string; kind: string; unit: string; purchase_rate_paise: number }[]),
    supabase.from('item_stock').select('item_id, qty').then((r) => must(r) as { item_id: string; qty: number }[]),
    getShops(),
    supabase.from('worker_payment').select('shop_id, date, kind, mode, amount_paise, note, worker:worker_id!inner(name)').is('deleted_at', null).gte('date', from).lt('date', to).order('date')
      .then((r) => must(r) as unknown as { shop_id: number; date: string; kind: string; mode: string; amount_paise: number; note: string | null; worker: { name: string } }[]),
  ]);
  // Worker salary and advances are money out too: the CA sees them with the expenses.
  // Only shop 1 open (app key): worker payments are readable for both shops, so keep the visible shops' ones.
  const allExpenses = [...expenses, ...workerPays.filter((p) => shops.some((s) => s.id === p.shop_id)).map((p) => ({
    shop_id: p.shop_id, date: p.date, category: p.kind === 'salary' ? 'Worker salary' : 'Worker advance (upaad)', mode: p.mode, amount_paise: p.amount_paise,
    note: [p.worker.name, p.note].filter(Boolean).join(', '),
  }))].sort((a, b) => a.date.localeCompare(b.date));
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));

  return {
    invoices: invoices.map((i) => ({ ...i, party_name: i.party.name, party_gstin: i.party.gstin })) as unknown as ReportData['invoices'],
    purchases: purchases.map((p) => ({ ...p, party_name: p.party.name, party_gstin: p.party.gstin, deleted: !!p.deleted_at })) as unknown as ReportData['purchases'],
    expenses: allExpenses,
    stock: items.map((i) => ({ ...i, qty: qty.get(i.id) ?? 0 })),
    shops: shops.map((s) => ({ id: s.id, name: s.name, gst_registered: s.gst_registered })),
  };
}
