import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { getDocFormData } from '@/lib/queries';
import { saveInvoice } from '../actions';

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  const { party } = await searchParams;
  const { business, parties, items } = await getDocFormData('invoice');
  if (!business) redirect('/settings');
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">New invoice</h1>
      <DocumentForm mode="invoice" parties={parties} items={items} businessState={business.state_code} defaultPartyId={party} save={saveInvoice} />
    </div>
  );
}
