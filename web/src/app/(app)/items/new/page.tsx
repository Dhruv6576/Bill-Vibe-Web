import { PageHeader } from '@/components/kit';
import { ItemForm } from '../ItemForm';
import { getT } from '@/lib/i18n/server';

export default async function NewItemPage() {
  const t = await getT();
  return (
    <div className="space-y-4">
      <PageHeader title={t('New item')} back={{ href: '/items', label: t('Items') }} sub={t('A product you sell, or a component you buy.')} />
      <ItemForm />
    </div>
  );
}
