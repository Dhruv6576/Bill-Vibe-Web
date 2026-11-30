import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { getDocFormData } from '@/lib/queries';
import { savePurchase } from '../actions';

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  const { party } = await searchParams;
  const { business, parties, items } = await getDocFormData('purchase');
  if (!business) redirect('/settings');
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">New purchase (items arrived)</h1>
      <DocumentForm mode="purchase" parties={parties} items={items} businessState={business.state_code} defaultPartyId={party} save={savePurchase} />
    </div>
  );
}
