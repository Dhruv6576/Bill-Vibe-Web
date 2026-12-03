import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import type { SaveResult } from '@/lib/save';
import { createServerSupabase } from '@/lib/supabase/server';
import { restoreInvoice } from '../../invoices/actions';
import { restorePurchase } from '../../purchases/actions';
import { restoreExpense, restoreItem, restoreParty, restorePayment } from '../actions';
import { getT } from '@/lib/i18n/server';

type Entry = { id: string; label: string; href?: string };

export default async function BinPage() {
  const t = await getT();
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
    { title: t('Cancelled invoices'), action: restoreInvoice, rows: invoices.map((r) => ({ id: r.id, label: `${r.doc_no} · ${formatINR(Number(r.total_paise))}`, href: `/invoices/${r.id}` })) },
    { title: t('Deleted purchases'), action: restorePurchase, rows: purchases.map((r) => ({ id: r.id, label: `${r.date}${r.supplier_bill_no ? ` · bill ${r.supplier_bill_no}` : ''} · ${formatINR(Number(r.total_paise))}`, href: `/purchases/${r.id}` })) },
    { title: t('Deleted payments'), action: restorePayment, rows: payments.map((r) => ({ id: r.id, label: `${r.date} · ${r.direction === 'in' ? 'received' : 'paid'} ${formatINR(Number(r.amount_paise))}` })) },
    { title: t('Deleted expenses'), action: restoreExpense, rows: expenses.map((r) => ({ id: r.id, label: `${r.date} · ${r.category} · ${formatINR(Number(r.amount_paise))}` })) },
    { title: t('Deleted parties'), action: restoreParty, rows: parties.map((r) => ({ id: r.id, label: r.name, href: `/parties/${r.id}` })) },
    { title: t('Deleted items'), action: restoreItem, rows: items.map((r) => ({ id: r.id, label: r.name, href: `/items/${r.id}` })) },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t('Recycle bin')} back={{ href: '/settings', label: t('Settings') }} sub={t('Nothing is ever erased. Restore anything here.')} />
      {groups.map((g) => (
        <section key={g.title} className="card space-y-2">
          <h2 className="section-title">{g.title} <span className="font-normal text-muted-foreground">({g.rows.length})</span></h2>
          {g.rows.length === 0 ? <p className="text-muted-foreground">{t('Empty')}</p> : g.rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 last:border-0">
              {r.href ? <Link href={r.href} className="font-medium text-primary hover:underline">{r.label}</Link> : <span>{r.label}</span>}
              <ActionButton action={g.action} id={r.id} label={t('Restore')} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
