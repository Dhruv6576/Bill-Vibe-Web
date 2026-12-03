import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData } from '@/lib/queries';
import { savePurchase } from '../actions';
import { getT } from '@/lib/i18n/server';

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  const t = await getT();
  const { party } = await searchParams;
  const { business, shops, parties, items, lastRates } = await getDocFormData('purchase');
  if (!business) redirect('/settings');
  return (
    <div className="space-y-4">
      <PageHeader title={t('New purchase')} sub={t('Enter the supplier bill for stock that arrived.')} back={{ href: '/purchases', label: t('Purchases') }} />
      <DocumentForm lastRates={lastRates} mode="purchase" parties={parties} items={items} shops={shops} defaultPartyId={party} save={savePurchase} />
    </div>
  );
}
