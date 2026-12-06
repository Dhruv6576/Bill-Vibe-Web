import { PageHeader } from '@/components/kit';
import { PartyForm } from '../PartyForm';
import { getT } from '@/lib/i18n/server';
import { getShops } from '@/lib/queries';

export default async function NewPartyPage() {
  const [t, shops] = await Promise.all([getT(), getShops()]);
  return (
    <div className="space-y-4">
      <PageHeader title={t('New party')} back={{ href: '/parties', label: t('Parties') }} sub={t('A customer you sell to, or a supplier you buy from.')} />
      <PartyForm shops={shops} />
    </div>
  );
}
