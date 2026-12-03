import { notFound, redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData, getDocument } from '@/lib/queries';
import { saveInvoice } from '../../actions';

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [doc, { business, parties, items, lastRates }] = await Promise.all([getDocument('invoice', id), getDocFormData('invoice')]);
  if (!doc) notFound();
  if (!business) redirect('/settings');
  if (doc.status === 'cancelled') redirect(`/invoices/${id}`);
  // A party deleted after billing must still appear in its own invoice.
  const allParties = parties.some((p) => p.id === doc.party_id) ? parties : [doc.party, ...parties];
  return (
    <div className="space-y-4">
      <PageHeader title={`Edit invoice ${doc.doc_no}`} back={{ href: `/invoices/${id}`, label: 'Back to invoice' }} />
      <DocumentForm lastRates={lastRates} mode="invoice" parties={allParties} items={items} businessState={business.state_code} business={business} doc={doc} save={saveInvoice} />
    </div>
  );
}
