import { notFound, redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { getDocFormData, getDocument } from '@/lib/queries';
import { savePurchase } from '../../actions';

export default async function EditPurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [doc, { business, parties, items }] = await Promise.all([getDocument('purchase', id), getDocFormData('purchase')]);
  if (!doc) notFound();
  if (!business) redirect('/settings');
  if (doc.deleted_at) redirect(`/purchases/${id}`);
  const allParties = parties.some((p) => p.id === doc.party_id) ? parties : [doc.party, ...parties];
  // Purchases store only inter_state; rebuild the supplier state the form shows.
  const withState = { ...doc, place_of_supply: doc.inter_state ? doc.party.state_code : business.state_code };
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">Edit purchase</h1>
      <DocumentForm mode="purchase" parties={allParties} items={items} businessState={business.state_code} doc={withState} save={savePurchase} />
    </div>
  );
}
