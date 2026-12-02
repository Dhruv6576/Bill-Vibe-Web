import { PageHeader } from '@/components/kit';
import { PartyForm } from '../PartyForm';

export default function NewPartyPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="New party" back={{ href: '/parties', label: 'Parties' }} sub="A customer you sell to, or a supplier you buy from." />
      <PartyForm />
    </div>
  );
}
