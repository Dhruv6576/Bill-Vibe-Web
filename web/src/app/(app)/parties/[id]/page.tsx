import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Balance } from '@/components/Balance';
import { DeleteButton } from '@/components/DeleteButton';
import { SharePdfButton } from '@/components/SharePdfButton';
import { maybe } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { getPartyLedger, type LedgerRow } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deleteParty } from '../actions';
import { PartyForm } from '../PartyForm';

const KIND: Record<LedgerRow['kind'], { label: string; href: (id: string) => string }> = {
  invoice: { label: 'Invoice', href: (id) => `/invoices/${id}` },
  purchase: { label: 'Purchase', href: (id) => `/purchases/${id}` },
  payment_in: { label: 'Payment received', href: () => '/payments' },
  payment_out: { label: 'Payment made', href: () => '/payments' },
};

export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const party = maybe(await supabase.from('party').select('*').eq('id', id).maybeSingle()) as Party | null;
  if (!party) notFound();
  const opening = Number(party.opening_balance_paise);
  const rows = await getPartyLedger(id, opening);
  const balance = rows.at(-1)?.balance ?? opening;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/parties" className="text-blue-800">← Parties</Link>
        <h1 className="page-title mt-2">{party.name}</h1>
        <p className="text-xl"><Balance paise={balance} /></p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/payments?new=1&party=${id}&direction=in`} className="btn btn-primary">Receive payment</Link>
        <Link href={`/payments?new=1&party=${id}&direction=out`} className="btn">Pay</Link>
        <Link href={`/invoices/new?party=${id}`} className="btn">New invoice</Link>
        <SharePdfButton url={`/api/pdf/statement/${id}`} filename={`Statement-${party.name.replace(/[^\w-]+/g, '_')}.pdf`} label="Share statement PDF" />
      </div>

      <section className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-0 text-lg font-bold">Ledger</h2>
        <table className="table">
          <thead><tr><th>Date</th><th>Particulars</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
          <tbody>
            <tr><td></td><td>Opening balance</td><td></td><td></td><td className="text-right">{formatINR(opening)}</td></tr>
            {rows.map((r) => (
              <tr key={`${r.kind}-${r.source_id}`}>
                <td className="whitespace-nowrap">{r.date}</td>
                <td><Link href={KIND[r.kind].href(r.source_id)} className="text-blue-800">{KIND[r.kind].label}</Link> <span className="text-slate-600">{r.ref}</span></td>
                <td className="text-right">{Number(r.debit_paise) ? formatINR(Number(r.debit_paise)) : ''}</td>
                <td className="text-right">{Number(r.credit_paise) ? formatINR(Number(r.credit_paise)) : ''}</td>
                <td className="text-right font-semibold">{formatINR(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Party details</h2>
        <PartyForm party={party} />
        <DeleteButton action={deleteParty} id={party.id} label="Delete party" redirectTo="/parties" />
      </section>
    </div>
  );
}
