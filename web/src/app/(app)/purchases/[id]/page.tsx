import { ArrowUpRight, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { DocumentView } from '@/components/DocumentView';
import { PageHeader } from '@/components/kit';
import { formatDate, formatDateTime } from '@/lib/month';
import { getDocument, getShop } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { deletePurchase, restorePurchase } from '../actions';

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDocument('purchase', id);
  if (!doc) notFound();
  const deleted = !!doc.deleted_at;
  const shop = await getShop(doc.shop_id);
  return (
    <div className="space-y-4">
      <PageHeader back={{ href: '/purchases', label: 'Purchases' }}
        title={doc.supplier_bill_no ? `Purchase bill ${doc.supplier_bill_no}` : 'Purchase'}
        sub={<><ShopTag shop={shop ?? undefined} className="mr-2" />{formatDate(doc.date)}{doc.created_at && <span className="ml-2 text-xs">Entered {formatDateTime(doc.created_at)}</span>}{deleted && <span className="chip ml-3 bg-pay-soft text-pay">Deleted</span>}</>} />
      {!deleted && (
        <div className="flex flex-wrap gap-2">
          <Link href={`/payments?new=1&party=${doc.party_id}&direction=out&purchase=${id}&shop=${doc.shop_id ?? 1}`} className="btn btn-primary"><ArrowUpRight aria-hidden />Pay supplier</Link>
          <Link href={`/purchases/${id}/edit`} className="btn"><Pencil aria-hidden />Edit</Link>
        </div>
      )}
      <DocumentView doc={doc} />
      <div className="border-t border-border pt-4">
        {deleted
          ? <ActionButton action={restorePurchase} id={id} label="Restore purchase" icon={<RotateCcw aria-hidden />} />
          : <ActionButton action={deletePurchase} id={id} label="Delete purchase" danger quiet icon={<Trash2 aria-hidden />}
              confirm="Delete this purchase? Its stock and the supplier balance go back. You can restore it later." />}
      </div>
    </div>
  );
}
