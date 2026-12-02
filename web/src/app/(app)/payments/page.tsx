import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { PaymentForm } from '@/components/MoneyForms';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/ui';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deletePayment } from './actions';

type Search = Promise<{ month?: string; new?: string; party?: string; direction?: string; invoice?: string; purchase?: string }>;
type Row = { id: string; date: string; direction: 'in' | 'out'; mode: string; amount_paise: number; reference: string | null; party: { id: string; name: string } };

const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', cheque: 'Cheque' };

export default async function PaymentsPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const [rows, parties] = await Promise.all([
    supabase.from('payment').select('id, date, direction, mode, amount_paise, reference, party:party_id!inner(id, name)')
      .is('deleted_at', null).gte('date', from).lt('date', to).order('date', { ascending: false }).order('created_at', { ascending: false })
      .then((r) => must(r) as unknown as Row[]),
    params.new ? supabase.from('party').select('*').is('deleted_at', null).order('name').then((r) => must(r) as Party[]) : Promise.resolve([] as Party[]),
  ]);
  const sum = (d: 'in' | 'out') => rows.filter((r) => r.direction === d).reduce((s, r) => s + Number(r.amount_paise), 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Payments" sub="Money received and paid">
        {!params.new && <Link href="/payments?new=1" className="btn btn-primary"><Plus aria-hidden />New payment</Link>}
      </PageHeader>

      {params.new && (
        <section className="space-y-3">
          <h2 className="section-title">New payment</h2>
          <PaymentForm parties={parties} defaults={params} />
        </section>
      )}

      <MonthNav month={month} path="/payments" />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-receive-soft px-4 py-3">
          <div className="text-sm text-receive">Received</div>
          <div className="num text-lg font-semibold text-receive">{formatINR(sum('in'))}</div>
        </div>
        <div className="rounded-xl bg-pay-soft px-4 py-3">
          <div className="text-sm text-pay">Paid</div>
          <div className="num text-lg font-semibold text-pay">{formatINR(sum('out'))}</div>
        </div>
      </div>

      {rows.length === 0 ? <Empty>No payments in this month.</Empty> : (
        <div className="rows">
          {rows.map((r) => {
            const inward = r.direction === 'in';
            const Icon = inward ? ArrowDownLeft : ArrowUpRight;
            return (
              <div key={r.id} className="row flex-wrap">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${inward ? 'bg-receive-soft text-receive' : 'bg-pay-soft text-pay'}`}>
                  <Icon className="size-5" aria-label={inward ? 'Received' : 'Paid'} />
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/parties/${r.party.id}`} className="block truncate font-semibold hover:underline">{r.party.name}</Link>
                  <Meta><span>{formatDate(r.date)}</span><span>{MODE[r.mode] ?? r.mode}</span>{r.reference && <span>Ref {r.reference}</span>}</Meta>
                </span>
                <span className={`num font-semibold whitespace-nowrap ${inward ? 'text-receive' : 'text-pay'}`}>
                  {inward ? '+' : '−'}{formatINR(Number(r.amount_paise))}
                </span>
                <ActionButton action={deletePayment} id={r.id} label="Delete" danger confirm="Delete this payment?" quiet />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
