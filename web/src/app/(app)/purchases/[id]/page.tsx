import { ArrowUpRight, Check, Package, Pencil, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { DocumentView } from '@/components/DocumentView';
import { PageHeader } from '@/components/kit';
import { formatDate, formatDateTime } from '@/lib/month';
import { getDocument, getShop, proofCounts } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { deletePurchase, markParcelArrived, restorePurchase, unmarkParcelArrived } from '../actions';
import { todayIST } from '@/lib/fy';
import { dueWords } from '@/lib/incoming';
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
      {!deleted && !!doc.incoming?.length && (
        <section className="card space-y-2">
          <h2 className="flex items-center gap-2 font-semibold"><Package className="size-4 text-gold" aria-hidden />{t('Parcels on the way')}</h2>
          <div className="rows">
            {doc.incoming.map((p) => {
              const due = dueWords(todayIST(), p.expected_date);
              return (
                <div key={p.id} className="row">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t('Parcel {n}', { n: p.position })}</span>
                    <span className="text-sm text-muted-foreground">
                      {p.arrived_on ? t('Arrived on {date}', { date: formatDate(p.arrived_on) }) : t('Expected {date}', { date: formatDate(p.expected_date) })}
                    </span>
                  </span>
                  {p.arrived_on
                    ? <><span className="chip bg-receive-soft text-receive">{t('Arrived')}</span>
                        <ActionButton action={unmarkParcelArrived} id={p.id} label={t('Not yet')} quiet icon={<Undo2 className="size-4" />} /></>
                    : <><span className={`chip ${due.late ? 'bg-pay-soft text-pay' : 'bg-hover-2 text-muted-foreground'}`}>{t(due.text, { n: due.n })}</span>
                        <ActionButton action={markParcelArrived} id={p.id} label={t('Arrived')} icon={<Check className="size-4" />} /></>}
                </div>
              );
            })}
          </div>
        </section>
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
