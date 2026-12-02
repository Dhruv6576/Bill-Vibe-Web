import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Phone, ReceiptText } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Balance } from '@/components/Balance';
import { DeleteButton } from '@/components/DeleteButton';
import { SharePdfButton } from '@/components/SharePdfButton';
import { PageHeader } from '@/components/kit';
import { maybe } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { formatDate } from '@/lib/month';
import { getPartyLedger, type LedgerRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deleteParty } from '../actions';
import { PartyForm } from '../PartyForm';

/** Accounting style: Dr = they owe us, Cr = we owe them. */
const drcr = (p: number) => (p === 0 ? formatINR(0) : `${formatINR(Math.abs(p))} ${p > 0 ? 'Dr' : 'Cr'}`);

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
  const supplierFirst = party.kind === 'supplier';
  const receive = <Link key="in" href={`/payments?new=1&party=${id}&direction=in`} className={`btn ${supplierFirst ? '' : 'btn-primary'}`}><ArrowDownLeft aria-hidden />Receive payment</Link>;
  const pay = <Link key="out" href={`/payments?new=1&party=${id}&direction=out`} className={`btn ${supplierFirst ? 'btn-primary' : ''}`}><ArrowUpRight aria-hidden />Pay</Link>;

  return (
    <div className="space-y-4">
      <PageHeader title={party.name} back={{ href: '/parties', label: 'Parties' }}
        sub={<span className="flex flex-wrap gap-x-4">
          <span>{party.gstin ? `GSTIN ${party.gstin}` : 'No GSTIN'}</span>
          {party.state_code && <span>{stateName(party.state_code)}</span>}
          {party.phone && <a href={`tel:${party.phone}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Phone className="size-4" aria-hidden />{party.phone}</a>}
        </span>} />

      <section className={`rounded-2xl p-5 ${balance > 0 ? 'bg-receive-soft' : balance < 0 ? 'bg-pay-soft' : 'bg-card border border-border'}`}>
        <div className="text-muted-foreground">Balance</div>
        <p className="num mt-1 text-[1.9rem] leading-tight"><Balance paise={balance} /></p>
      </section>

      <div className="flex flex-wrap gap-2">
        {supplierFirst ? [pay, receive] : [receive, pay]}
        <Link href={`/payments?transfer=1&from=${id}`} className="btn"><ArrowLeftRight aria-hidden />Pays another party</Link>
        <Link href={`/invoices/new?party=${id}`} className="btn"><ReceiptText aria-hidden />New invoice</Link>
        <SharePdfButton url={`/api/pdf/statement/${id}`} filename={`Statement-${party.name.replace(/[^\w-]+/g, '_')}.pdf`} label="Share statement" />
      </div>

      <section className="space-y-3">
        <h2 className="section-title">Ledger</h2>
        <div className="overflow-x-auto rounded-[20px] border bg-card">
          <table className="table">
            <thead><tr><th>Date</th><th>Particulars</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              <tr className="bg-muted/40"><td></td><td className="font-medium">Opening balance</td><td></td><td></td><td className="num text-right font-semibold whitespace-nowrap">{drcr(opening)}</td></tr>
              {rows.map((r) => (
                <tr key={`${r.kind}-${r.source_id}`}>
                  <td className="whitespace-nowrap">{formatDate(r.date)}</td>
                  <td><Link href={KIND[r.kind].href(r.source_id)} className="font-medium text-primary hover:underline">{KIND[r.kind].label}</Link> <span className="text-muted-foreground">{r.ref}</span></td>
                  <td className="num text-right">{Number(r.debit_paise) ? formatINR(Number(r.debit_paise)) : ''}</td>
                  <td className="num text-right">{Number(r.credit_paise) ? formatINR(Number(r.credit_paise)) : ''}</td>
                  <td className={`num text-right font-semibold whitespace-nowrap ${r.balance < 0 ? 'text-pay' : ''}`}>{drcr(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">Debit: they owe more (invoice, money paid to them). Credit: they owe less (purchase, money received).</p>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Party details</h2>
        <PartyForm party={party} />
        <DeleteButton action={deleteParty} id={party.id} label="Delete party" redirectTo="/parties" />
      </section>
    </div>
  );
}
