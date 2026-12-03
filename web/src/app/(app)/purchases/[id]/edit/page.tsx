import { notFound, redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData, getDocument } from '@/lib/queries';
import { savePurchase } from '../../actions';
import { getT } from '@/lib/i18n/server';

export default async function EditPurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const [doc, { business, shops, parties, items, lastRates }] = await Promise.all([getDocument('purchase', id), getDocFormData('purchase')]);
  if (!doc) notFound();
  if (!business) redirect('/settings');
  if (doc.deleted_at) redirect(`/purchases/${id}`);
  const allParties = parties.some((p) => p.id === doc.party_id) ? parties : [doc.party, ...parties];
  // Purchases store only inter_state; rebuild the supplier state the form shows.
  const withState = { ...doc, place_of_supply: doc.inter_state ? doc.party.state_code : business.state_code };
  return (
    <div className="space-y-4">
      <PageHeader title={t('Edit purchase')} back={{ href: `/purchases/${id}`, label: 'Back to purchase' }} />
      <DocumentForm lastRates={lastRates} mode="purchase" parties={allParties} items={items} shops={shops} doc={withState} save={savePurchase} />
    </div>
  );
}
