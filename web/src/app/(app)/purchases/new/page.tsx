import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData } from '@/lib/queries';
import { savePurchase } from '../actions';

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  const { party } = await searchParams;
  const { business, parties, items, lastRates } = await getDocFormData('purchase');
  if (!business) redirect('/settings');
  return (
    <div className="space-y-4">
      <PageHeader title="New purchase" sub="Enter the supplier bill for stock that arrived." back={{ href: '/purchases', label: 'Purchases' }} />
      <DocumentForm lastRates={lastRates} mode="purchase" parties={parties} items={items} businessState={business.state_code} defaultPartyId={party} save={savePurchase} />
    </div>
  );
}
