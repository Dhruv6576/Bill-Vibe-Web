import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { PaymentForm, TransferForm } from '@/components/MoneyForms';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deletePayment } from './actions';

type Search = Promise<{ month?: string; new?: string; transfer?: string; from?: string; party?: string; direction?: string; invoice?: string; purchase?: string }>;
type Row = { id: string; date: string; direction: 'in' | 'out'; mode: string; amount_paise: number; reference: string | null; transfer_id: string | null; party: { id: string; name: string } };

const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', cheque: 'Cheque', transfer: 'Party transfer' };

export default async function PaymentsPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const [rows, parties] = await Promise.all([
    supabase.from('payment').select('id, date, direction, mode, amount_paise, reference, transfer_id, party:party_id!inner(id, name)')
      .is('deleted_at', null).gte('date', from).lt('date', to).order('date', { ascending: false }).order('created_at', { ascending: false })
      .then((r) => must(r) as unknown as Row[]),
    params.new || params.transfer ? supabase.from('party').select('*').is('deleted_at', null).order('name').then((r) => must(r) as Party[]) : Promise.resolve([] as Party[]),
  ]);
  // Cash and bank only: a party transfer never touches our money.
  const sum = (d: 'in' | 'out') => rows.filter((r) => r.direction === d && !r.transfer_id).reduce((s, r) => s + Number(r.amount_paise), 0);
  const transfers = rows.filter((r) => r.transfer_id && r.direction === 'out').reduce((s, r) => s + Number(r.amount_paise), 0);
  // Show each transfer once: the 'out' row, with the payer taken from its 'in' twin.
  const payer = new Map(rows.filter((r) => r.transfer_id && r.direction === 'in').map((r) => [r.transfer_id, r.party]));
  const list = rows.filter((r) => !(r.transfer_id && r.direction === 'in'));
  const adding = params.new || params.transfer;

  return (
    <div className="space-y-4">
      <PageHeader title="Payments" sub="Money received and paid">
        {!adding && <Link href="/payments?transfer=1" className="btn"><ArrowLeftRight aria-hidden />Party to party</Link>}
        {!adding && <Link href="/payments?new=1" className="btn btn-primary"><Plus aria-hidden />New payment</Link>}
      </PageHeader>

      {params.new && (
        <section className="space-y-3">
          <h2 className="section-title">New payment</h2>
          <PaymentForm parties={parties} defaults={params} />
        </section>
      )}

      {params.transfer && (
        <section className="space-y-3">
          <h2 className="section-title">Party to party transfer</h2>
          <TransferForm parties={parties} defaults={{ from: params.from }} />
        </section>
      )}

      <MonthNav month={month} path="/payments" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">Received</div>
          <div className="num text-lg font-semibold text-receive">{formatINR(sum('in'))}</div>
        </div>
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">Paid</div>
          <div className="num text-lg font-semibold text-pay">{formatINR(sum('out'))}</div>
        </div>

        <div className="card col-span-2 py-3 sm:col-span-1 sm:py-4">
          <div className="text-sm text-muted-foreground">Party to party</div>
          <div className="num text-lg font-semibold text-gold">{formatINR(transfers)}</div>
        </div>
      </div>

      {list.length === 0 ? <Empty>No payments in this month.</Empty> : (
        <div className="rows">
          {list.map((r) => {
            const from = r.transfer_id ? payer.get(r.transfer_id) : undefined;
            if (r.transfer_id) {
              return (
                <div key={r.id} className="row flex-wrap">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold/15 text-gold">
                    <ArrowLeftRight className="size-5" aria-label="Party to party" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-semibold">
                      {from ? <Link href={`/parties/${from.id}`} className="truncate hover:underline">{from.name}</Link> : 'A party'}
                      <span className="text-gold" aria-label="paid">→</span>
                      <Link href={`/parties/${r.party.id}`} className="truncate hover:underline">{r.party.name}</Link>
                    </span>
                    <Meta><span>{formatDate(r.date)}</span><span>Party transfer</span>{r.reference?.includes(', ') && <span>Ref {r.reference.split(', ').slice(1).join(', ')}</span>}</Meta>
                  </span>
                  <span className="num font-semibold whitespace-nowrap text-gold">{formatINR(Number(r.amount_paise))}</span>
                  <ActionButton action={deletePayment} id={r.id} label="Delete" danger confirm="Delete this transfer? Both parties' balances go back." quiet />
                </div>
              );
            }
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
