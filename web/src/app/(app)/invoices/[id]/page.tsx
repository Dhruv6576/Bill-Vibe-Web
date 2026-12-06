import { ArrowDownLeft, Ban, Copy, Download, Pencil, Printer, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { ActionButton } from '@/components/ActionButton';
import { Balance } from '@/components/Balance';
import { InvoicePaper } from '@/components/InvoicePaper';
import { PageHeader } from '@/components/kit';
import { SharePdfButton } from '@/components/SharePdfButton';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { allocateParty, type LedgerLite } from '@/lib/allocation';
import { formatINR } from '@/lib/gst';
import { formatDate, formatDateTime } from '@/lib/month';
import { getDocument, getShop, signedAssetUrl, proofCounts } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';
import { createServerSupabase } from '@/lib/supabase/server';
import { invoiceMessage, waLink } from '@/lib/receipt';
import { upiUri } from '@/lib/upi';
import { cancelInvoice, restoreInvoice } from '../actions';
import { ProofButton } from '@/components/ProofButton';

const PILL: Record<string, [string, string]> = {
  paid: [k('Paid'), 'bg-receive-soft text-receive'], partial: [k('Partly paid'), 'bg-warn-soft text-warn'],
  unpaid: [k('Unpaid'), 'bg-pay-soft text-pay'], cancelled: [k('Cancelled'), 'bg-hover-2 text-muted-foreground'],
};

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const supabase = await createServerSupabase();
  const doc = await getDocument('invoice', id);
  const business = doc && await getShop(doc.shop_id);
  if (!doc || !business) notFound();

  // This shop's book only: payments to the other shop do not settle this invoice.
  const [ledger, balance, logoUrl, signatureUrl, proofs] = await Promise.all([
    supabase.from('party_ledger').select('kind, source_id, date, created_at, debit_paise, credit_paise').eq('party_id', doc.party_id).eq('shop_id', business.id).then((r) => must(r) as LedgerLite[]),
    supabase.from('party_shop_balance').select('balance_paise').eq('party_id', doc.party_id).eq('shop_id', business.id).maybeSingle().then((r) => r.data as { balance_paise: number } | null),
    signedAssetUrl(business.logo_path),
    signedAssetUrl(business.signature_path),
    proofCounts('invoice', [id]),
  ]);
  const cancelled = doc.status === 'cancelled';
  const alloc = allocateParty(ledger).get(id) ?? { paid: 0, due: Number(doc.total_paise), status: 'unpaid' as const };
  const status = cancelled ? 'cancelled' : alloc.status;
  const total = Number(doc.total_paise);
  const upiQr = business.upi_id && !cancelled && alloc.due > 0 && doc.show_amounts !== false && doc.show_bank !== false
    ? await QRCode.toDataURL(upiUri({ upiId: business.upi_id, payeeName: business.name, amountPaise: total, note: doc.doc_no }), { margin: 1 })
    : undefined;
  // The link changes whenever the invoice changes (edit, cancel, restore), so no old copy of the PDF is ever shown.
  const pdf = `/api/pdf/invoice/${id}?v=${encodeURIComponent((doc as { updated_at?: string }).updated_at ?? '')}`;
  const message = invoiceMessage({ party: doc.party.name, docNo: doc.doc_no!, date: doc.date, totalPaise: total, duePaise: cancelled ? 0 : alloc.due, business: { name: business.name, phone: business.phone ?? null } });
  const filename = `${doc.doc_no!.replaceAll('/', '-')}.pdf`;

  return (
    <div className="space-y-4">
      <PageHeader back={{ href: '/invoices', label: t('Invoices') }} title={<>{t('Invoice')} <span className="font-mono">{doc.doc_no}</span></>}
        sub={<span className="flex flex-wrap items-center gap-2"><ShopTag shop={business} />{formatDate(doc.date)}{doc.created_at && <span className="text-xs">{t('Made {when}', { when: formatDateTime(doc.created_at) })}</span>}{doc.show_amounts === false && <span className="chip bg-hover-2 text-muted-foreground">{t('Printed without prices')}</span>}{doc.show_bank === false && <span className="chip bg-hover-2 text-muted-foreground">{t('No bank details or QR')}</span>}<span className={`chip ${PILL[status][1]}`}>{t(PILL[status][0])}</span>{doc.due_date && !cancelled && alloc.due > 0 && <span className={`chip ${doc.due_date < todayIST() ? 'bg-pay-soft text-pay' : 'bg-hover-2 text-muted-foreground'}`}>{doc.due_date < todayIST() ? t('Overdue since {date}', { date: formatDate(doc.due_date) }) : t('Payment due {date}', { date: formatDate(doc.due_date) })}</span>}</span>} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* The invoice paper */}
        <div className="order-2 overflow-auto rounded-2xl border bg-[#2a2825]/40 p-3 sm:p-5 xl:order-1 dark:bg-black/40">
          <div className="mx-auto w-[794px] [zoom:0.45] sm:[zoom:0.75] lg:[zoom:0.85] 2xl:[zoom:1]">
            <InvoicePaper doc={doc} business={business} logoUrl={logoUrl} signatureUrl={signatureUrl} upiQr={upiQr} />
          </div>
        </div>

        {/* Actions and money */}
        <aside className="order-1 space-y-3 xl:sticky xl:top-20 xl:order-2">
          <section className="card space-y-3">
            <div>
              <div className="text-xs font-medium text-muted-foreground">{t('Invoice total')}</div>
              <div className="kpi-num is-gold mt-1 text-3xl">{formatINR(total)}</div>
            </div>
            {!cancelled && (
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-receive-soft px-3 py-2"><dt className="text-xs text-receive">{t('Received')}</dt><dd className="num font-semibold text-receive">{formatINR(alloc.paid)}</dd></div>
                <div className="rounded-xl bg-pay-soft px-3 py-2"><dt className="text-xs text-pay">{t('Due')}</dt><dd className="num font-semibold text-pay">{formatINR(alloc.due)}</dd></div>
              </dl>
            )}
            <div className="grid gap-2">
              <SharePdfButton key={pdf} url={pdf} filename={filename} label={t('Share on WhatsApp')} text={message}
                wa={waLink(doc.party.phone, message)} />
              <div className="grid grid-cols-2 gap-2">
                <a href={pdf} download={filename} className="btn"><Download />{t('Download')}</a>
                <a href={pdf} target="_blank" rel="noopener" className="btn"><Printer />{t('Print')}</a>
              </div>
              {!cancelled && alloc.due > 0 && (
                <Link href={`/payments?new=1&party=${doc.party_id}&direction=in&invoice=${id}&shop=${business.id}`} className="btn btn-gold font-semibold"><ArrowDownLeft />{t('Receive payment')}</Link>
              )}
              <div className="grid grid-cols-2 gap-2">
                {!cancelled && <Link href={`/invoices/${id}/edit`} className="btn"><Pencil />{t('Edit')}</Link>}
                <Link href={`/invoices/new?from=${id}`} className={`btn ${cancelled ? 'col-span-2' : ''}`}><Copy />{t('Copy to new')}</Link>
              </div>
              <ProofButton kind="invoice" id={id} count={proofs.get(id) ?? 0} label />
            </div>
          </section>

          <Link href={`/parties/${doc.party_id}`} className="card block hover:border-gold-2/40">
            <div className="text-xs text-muted-foreground">{t('{party}: balance with {shop}', { party: doc.party.name, shop: business.short_name || business.name })}</div>
            <div className="num mt-0.5"><Balance paise={Number(balance?.balance_paise ?? 0)} /></div>
            {doc.party.phone && <div className="mt-1 text-xs text-muted-foreground">{t('Phone')} {doc.party.phone}</div>}
          </Link>

          <div className="px-1">
            {cancelled
              ? <ActionButton action={restoreInvoice} id={id} label={t('Restore invoice')} icon={<RotateCcw aria-hidden />} />
              : <ActionButton action={cancelInvoice} id={id} label={t('Cancel invoice')} danger quiet icon={<Ban aria-hidden />}
                  confirm={t('Cancel this invoice? Stock and the party balance go back. The number is kept.')} />}
          </div>
        </aside>
      </div>
    </div>
  );
}
