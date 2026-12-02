import { PageHeader } from '@/components/ui';
import { ItemForm } from '../ItemForm';

export default function NewItemPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="New item" back={{ href: '/items', label: 'Items' }} sub="A product you sell, or a component you buy." />
      <ItemForm />
    </div>
  );
}
