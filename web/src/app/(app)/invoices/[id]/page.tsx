import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { DocumentView } from '@/components/DocumentView';
import { SharePdfButton } from '@/components/SharePdfButton';
import { getDocument } from '@/lib/queries';
import { cancelInvoice, restoreInvoice } from '../actions';

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDocument('invoice', id);
  if (!doc) notFound();
  const cancelled = doc.status === 'cancelled';

  return (
    <div className="max-w-4xl space-y-4">
      <Link href="/invoices" className="text-blue-800">← Invoices</Link>
      <h1 className="page-title">
        Invoice {doc.doc_no}
        {cancelled && <span className="ml-3 rounded bg-red-100 px-2 py-1 text-base text-red-800">CANCELLED</span>}
      </h1>
      <div className="flex flex-wrap gap-2">
        <SharePdfButton url={`/api/pdf/invoice/${id}`} filename={`${doc.doc_no!.replaceAll('/', '-')}.pdf`} />
        {!cancelled && <Link href={`/invoices/${id}/edit`} className="btn">Edit</Link>}
        {!cancelled && <Link href={`/payments?new=1&party=${doc.party_id}&direction=in&invoice=${id}`} className="btn">Receive payment</Link>}
        {cancelled
          ? <ActionButton action={restoreInvoice} id={id} label="Restore invoice" />
          : <ActionButton action={cancelInvoice} id={id} label="Cancel invoice" danger
              confirm="Cancel this invoice? Stock and the party balance go back. The number is kept." />}
      </div>
      <DocumentView doc={doc} />
    </div>
  );
}
