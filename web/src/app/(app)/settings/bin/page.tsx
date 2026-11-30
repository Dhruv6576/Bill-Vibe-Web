import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import type { SaveResult } from '@/lib/save';
import { createServerSupabase } from '@/lib/supabase/server';
import { restoreInvoice } from '../../invoices/actions';
import { restorePurchase } from '../../purchases/actions';
import { restoreExpense, restoreItem, restoreParty, restorePayment } from '../actions';

type Entry = { id: string; label: string; href?: string };

export default async function BinPage() {
  const supabase = await createServerSupabase();
  const q = <T,>(p: PromiseLike<{ data: T; error: { message: string } | null }>) => Promise.resolve(p).then((r) => must(r));
  const [invoices, purchases, payments, expenses, parties, items] = await Promise.all([
    q(supabase.from('invoice').select('id, doc_no, total_paise').eq('status', 'cancelled').order('date', { ascending: false })),
    q(supabase.from('purchase').select('id, date, supplier_bill_no, total_paise').not('deleted_at', 'is', null)),
    q(supabase.from('payment').select('id, date, direction, amount_paise').not('deleted_at', 'is', null)),
    q(supabase.from('expense').select('id, date, category, amount_paise').not('deleted_at', 'is', null)),
    q(supabase.from('party').select('id, name').not('deleted_at', 'is', null)),
    q(supabase.from('item').select('id, name').not('deleted_at', 'is', null)),
  ]);

  const groups: { title: string; action: (id: string) => Promise<SaveResult<unknown>>; rows: Entry[] }[] = [
    { title: 'Cancelled invoices', action: restoreInvoice, rows: invoices.map((r) => ({ id: r.id, label: `${r.doc_no} · ${formatINR(Number(r.total_paise))}`, href: `/invoices/${r.id}` })) },
    { title: 'Deleted purchases', action: restorePurchase, rows: purchases.map((r) => ({ id: r.id, label: `${r.date}${r.supplier_bill_no ? ` · bill ${r.supplier_bill_no}` : ''} · ${formatINR(Number(r.total_paise))}`, href: `/purchases/${r.id}` })) },
    { title: 'Deleted payments', action: restorePayment, rows: payments.map((r) => ({ id: r.id, label: `${r.date} · ${r.direction === 'in' ? 'received' : 'paid'} ${formatINR(Number(r.amount_paise))}` })) },
    { title: 'Deleted expenses', action: restoreExpense, rows: expenses.map((r) => ({ id: r.id, label: `${r.date} · ${r.category} · ${formatINR(Number(r.amount_paise))}` })) },
    { title: 'Deleted parties', action: restoreParty, rows: parties.map((r) => ({ id: r.id, label: r.name, href: `/parties/${r.id}` })) },
    { title: 'Deleted items', action: restoreItem, rows: items.map((r) => ({ id: r.id, label: r.name, href: `/items/${r.id}` })) },
  ];

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/settings" className="text-blue-800">← Settings</Link>
      <h1 className="page-title">Recycle bin</h1>
      <p className="text-slate-600">Nothing is ever erased. Restore anything here.</p>
      {groups.map((g) => (
        <section key={g.title} className="card space-y-2">
          <h2 className="text-lg font-bold">{g.title}</h2>
          {g.rows.length === 0 ? <p className="text-slate-500">Empty</p> : g.rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0">
              {r.href ? <Link href={r.href} className="text-blue-800">{r.label}</Link> : <span>{r.label}</span>}
              <ActionButton action={g.action} id={r.id} label="Restore" />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
