import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData, getDocument } from '@/lib/queries';
import { saveInvoice } from '../actions';

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ party?: string; from?: string }> }) {
  const { party, from } = await searchParams;
  const [{ business, parties, items, lastRates }, copy] = await Promise.all([
    getDocFormData('invoice'),
    from ? getDocument('invoice', from) : Promise.resolve(null),
  ]);
  if (!business) redirect('/settings');
  return (
    <div className="space-y-4">
      <PageHeader title="New invoice" back={{ href: '/invoices', label: 'Invoices' }}
        sub={copy ? `Copied from ${copy.doc_no}. Check quantities and rates, then save.` : undefined} />
      <DocumentForm lastRates={lastRates} mode="invoice" parties={parties} items={items} businessState={business.state_code} business={business}
        defaultPartyId={party} copyFrom={copy ?? undefined} save={saveInvoice} />
    </div>
  );
}
