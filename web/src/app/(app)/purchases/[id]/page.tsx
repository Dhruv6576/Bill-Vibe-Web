import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { DocumentView } from '@/components/DocumentView';
import { getDocument } from '@/lib/queries';
import { deletePurchase, restorePurchase } from '../actions';

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDocument('purchase', id);
  if (!doc) notFound();
  const deleted = !!doc.deleted_at;
  return (
    <div className="max-w-4xl space-y-4">
      <Link href="/purchases" className="text-blue-800">← Purchases</Link>
      <h1 className="page-title">
        Purchase{doc.supplier_bill_no ? ` – bill ${doc.supplier_bill_no}` : ''}
        {deleted && <span className="ml-3 rounded bg-red-100 px-2 py-1 text-base text-red-800">DELETED</span>}
      </h1>
      <div className="flex flex-wrap gap-2">
        {!deleted && <Link href={`/purchases/${id}/edit`} className="btn">Edit</Link>}
        {!deleted && <Link href={`/payments?new=1&party=${doc.party_id}&direction=out&purchase=${id}`} className="btn">Pay supplier</Link>}
        {deleted
          ? <ActionButton action={restorePurchase} id={id} label="Restore purchase" />
          : <ActionButton action={deletePurchase} id={id} label="Delete purchase" danger
              confirm="Delete this purchase? Its stock and the supplier balance go back. You can restore it later." />}
      </div>
      <DocumentView doc={doc} />
    </div>
  );
}
