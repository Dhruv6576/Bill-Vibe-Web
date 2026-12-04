import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData, getDocument } from '@/lib/queries';
import { saveInvoice } from '../actions';
import { getT } from '@/lib/i18n/server';

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ party?: string; from?: string }> }) {
  const t = await getT();
  const { party, from } = await searchParams;
  const [{ business, shops, images, parties, items, lastRates }, copy] = await Promise.all([
    getDocFormData('invoice'),
    from ? getDocument('invoice', from) : Promise.resolve(null),
  ]);
  if (!business) redirect('/settings');
  return (
    <div className="space-y-4">
      <PageHeader title={t('New invoice')} back={{ href: '/invoices', label: t('Invoices') }}
        sub={copy ? t('Copied from {no}. Check quantities and rates, then save.', { no: copy.doc_no ?? '' }) : undefined} />
      <DocumentForm lastRates={lastRates} mode="invoice" parties={parties} items={items} shops={shops} images={images}
        defaultPartyId={party} copyFrom={copy ?? undefined} save={saveInvoice} />
    </div>
  );
}
