import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { PaymentForm } from '@/components/MoneyForms';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deletePayment } from './actions';

type Search = Promise<{ month?: string; new?: string; party?: string; direction?: string; invoice?: string; purchase?: string }>;
type Row = { id: string; date: string; direction: 'in' | 'out'; mode: string; amount_paise: number; reference: string | null; party: { id: string; name: string } };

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">Payments</h1>
        {!params.new && <Link href="/payments?new=1" className="btn btn-primary">+ New payment</Link>}
      </div>
      {params.new && <PaymentForm parties={parties} defaults={params} />}
      <form className="flex gap-2">
        <input type="month" name="month" defaultValue={month} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <button className="btn">Show</button>
      </form>
      <p className="text-lg">Received <strong className="text-green-700">{formatINR(sum('in'))}</strong> · Paid <strong className="text-red-700">{formatINR(sum('out'))}</strong></p>
      {rows.length === 0 ? <p className="card">No payments in this month.</p> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Party</th><th className="text-right">Amount</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{r.date}<div className="text-sm text-slate-500">{r.mode.toUpperCase()}{r.reference ? ` · ${r.reference}` : ''}</div></td>
                  <td><Link href={`/parties/${r.party.id}`} className="text-blue-800">{r.party.name}</Link></td>
                  <td className={`text-right whitespace-nowrap font-semibold ${r.direction === 'in' ? 'text-green-700' : 'text-red-700'}`}>
                    {r.direction === 'in' ? '+' : '−'}{formatINR(Number(r.amount_paise))}
                  </td>
                  <td><ActionButton action={deletePayment} id={r.id} label="Delete" danger confirm="Delete this payment?" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
