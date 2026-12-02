import { PageHeader } from '@/components/kit';
import { ItemForm } from '../ItemForm';

export default function NewItemPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="New item" back={{ href: '/items', label: 'Items' }} sub="A product you sell, or a component you buy." />
      <ItemForm />
    </div>
  );
}
