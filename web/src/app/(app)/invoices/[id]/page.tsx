import { ArrowDownLeft, Ban, Copy, Pencil, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { Balance } from '@/components/Balance';
import { DocumentView } from '@/components/DocumentView';
import { SharePdfButton } from '@/components/SharePdfButton';
import { PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { formatDate } from '@/lib/month';
import { getDocument } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { cancelInvoice, restoreInvoice } from '../actions';

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const [doc, linked] = await Promise.all([
    getDocument('invoice', id),
    supabase.from('payment').select('amount_paise').eq('invoice_id', id).is('deleted_at', null).then((r) => must(r) as { amount_paise: number }[]),
  ]);
  if (!doc) notFound();
  const balance = must(await supabase.from('party_balance').select('balance_paise').eq('party_id', doc.party_id).maybeSingle()) as { balance_paise: number } | null;
  const cancelled = doc.status === 'cancelled';
  const received = linked.reduce((s, p) => s + Number(p.amount_paise), 0);

  return (
    <div className="space-y-5">
      <PageHeader back={{ href: '/invoices', label: 'Invoices' }}
        title={<>Invoice {doc.doc_no}</>}
        sub={<>{formatDate(doc.date)}{cancelled && <span className="chip ml-3 bg-pay-soft text-pay">Cancelled</span>}</>} />

      <div className="flex flex-wrap gap-2">
        <SharePdfButton url={`/api/pdf/invoice/${id}`} filename={`${doc.doc_no!.replaceAll('/', '-')}.pdf`}
          text={`Invoice ${doc.doc_no} for ${formatINR(Number(doc.total_paise))}`} />
        {!cancelled && <Link href={`/payments?new=1&party=${doc.party_id}&direction=in&invoice=${id}`} className="btn"><ArrowDownLeft aria-hidden />Receive payment</Link>}
        {!cancelled && <Link href={`/invoices/${id}/edit`} className="btn"><Pencil aria-hidden />Edit</Link>}
        <Link href={`/invoices/new?from=${id}`} className="btn"><Copy aria-hidden />Copy to new</Link>
      </div>

      {!cancelled && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card py-3">
            <div className="text-sm text-muted-foreground">Received against this invoice</div>
            <div className="num font-semibold">{formatINR(received)}{received >= Number(doc.total_paise) && received > 0 ? ' (fully paid)' : ''}</div>
          </div>
          <Link href={`/parties/${doc.party_id}`} className="card block py-3 hover:border-primary/40">
            <div className="text-sm text-muted-foreground">{doc.party.name}: overall balance</div>
            <div className="num"><Balance paise={Number(balance?.balance_paise ?? 0)} /></div>
          </Link>
        </div>
      )}

      <DocumentView doc={doc} />

      <div className="border-t border-border pt-4">
        {cancelled
          ? <ActionButton action={restoreInvoice} id={id} label="Restore invoice" icon={<RotateCcw aria-hidden />} />
          : <ActionButton action={cancelInvoice} id={id} label="Cancel invoice" danger quiet icon={<Ban aria-hidden />}
              confirm="Cancel this invoice? Stock and the party balance go back. The number is kept." />}
      </div>
    </div>
  );
}
