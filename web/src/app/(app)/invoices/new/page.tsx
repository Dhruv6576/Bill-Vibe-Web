import { redirect } from 'next/navigation';
import { DocumentForm } from '@/components/DocumentForm';
import { PageHeader } from '@/components/kit';
import { getDocFormData, getDocument } from '@/lib/queries';
import { saveInvoice } from '../actions';
import { getT } from '@/lib/i18n/server';
import { fyLabel, todayIST } from '@/lib/fy';
import { createServerSupabase } from '@/lib/supabase/server';

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ party?: string; from?: string }> }) {
  const t = await getT();
  const { party, from } = await searchParams;
  const [{ business, shops, images, parties, items, lastRates }, copy] = await Promise.all([
    getDocFormData('invoice'),
    from ? getDocument('invoice', from) : Promise.resolve(null),
  ]);
  if (!business) redirect('/settings');
  // Next invoice number per shop, filled in on the form (it can be changed there).
  const supabase = await createServerSupabase();
  const fy = fyLabel(todayIST());
  const nextSeq = Object.fromEntries(await Promise.all(shops.map(async (s) =>
    [s.id, Number((await supabase.rpc('next_invoice_seq', { p_shop: s.id, p_fy: fy })).data ?? 0)] as const)));
  return (
    <div className="space-y-4">
      <PageHeader title={t('New invoice')} back={{ href: '/invoices', label: t('Invoices') }}
        sub={copy ? t('Copied from {no}. Check quantities and rates, then save.', { no: copy.doc_no ?? '' }) : undefined} />
      <DocumentForm lastRates={lastRates} mode="invoice" parties={parties} items={items} shops={shops} images={images}
        defaultPartyId={party} copyFrom={copy ?? undefined} nextSeq={nextSeq} save={saveInvoice} />
    </div>
  );
}
