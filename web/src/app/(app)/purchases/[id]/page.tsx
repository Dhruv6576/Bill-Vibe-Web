import { ArrowUpRight, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { DocumentView } from '@/components/DocumentView';
import { PageHeader } from '@/components/kit';
import { formatDate, formatDateTime } from '@/lib/month';
import { getDocument, getShop, proofCounts } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { deletePurchase, restorePurchase } from '../actions';
import { getT } from '@/lib/i18n/server';
import { ProofButton } from '@/components/ProofButton';

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const doc = await getDocument('purchase', id);
  if (!doc) notFound();
  const deleted = !!doc.deleted_at;
  const [shop, proofs] = await Promise.all([getShop(doc.shop_id), proofCounts('purchase', [id])]);
  return (
    <div className="space-y-4">
      <PageHeader back={{ href: '/purchases', label: t('Purchases') }}
        title={doc.supplier_bill_no ? t('Purchase bill {no}', { no: doc.supplier_bill_no }) : t('Purchase')}
        sub={<><ShopTag shop={shop ?? undefined} className="mr-2" />{formatDate(doc.date)}{doc.created_at && <span className="ml-2 text-xs">{t('Entered')} {formatDateTime(doc.created_at)}</span>}{deleted && <span className="chip ml-3 bg-pay-soft text-pay">{t('Deleted')}</span>}</>} />
      {!deleted && (
        <div className="flex flex-wrap gap-2">
          <Link href={`/payments?new=1&party=${doc.party_id}&direction=out&purchase=${id}&shop=${doc.shop_id ?? 1}`} className="btn btn-primary"><ArrowUpRight aria-hidden />{t('Pay supplier')}</Link>
          <Link href={`/purchases/${id}/edit`} className="btn"><Pencil aria-hidden />{t('Edit')}</Link>
          <ProofButton kind="purchase" id={id} count={proofs.get(id) ?? 0} label />
        </div>
      )}
      <DocumentView doc={doc} />
      <div className="border-t border-border pt-4">
        {deleted
          ? <ActionButton action={restorePurchase} id={id} label={t('Restore purchase')} icon={<RotateCcw aria-hidden />} />
          : <ActionButton action={deletePurchase} id={id} label={t('Delete purchase')} danger quiet icon={<Trash2 aria-hidden />}
              confirm={t('Delete this purchase? Its stock and the supplier balance go back. You can restore it later.')} />}
      </div>
    </div>
  );
}
