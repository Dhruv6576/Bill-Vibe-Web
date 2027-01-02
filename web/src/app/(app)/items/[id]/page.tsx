import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteButton } from '@/components/DeleteButton';
import { StockEntryForm } from '@/components/StockEntryForm';
import { Empty, PageHeader } from '@/components/kit';
import { maybe, must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime } from '@/lib/month';
import { withRunningBalance } from '@/lib/register';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Item, Movement } from '@/lib/types';
import { deleteItem } from '../actions';
import { ItemForm } from '../ItemForm';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';

const KIND: Record<Movement['kind'], { label: string; cls: string }> = {
  opening: { label: k('Opening'), cls: 'bg-muted text-foreground' },
  purchase: { label: k('Purchase'), cls: 'bg-receive-soft text-receive' },
  sale: { label: k('Sale'), cls: 'bg-primary/10 text-primary' },
  made: { label: k('Made'), cls: 'bg-receive-soft text-receive' },
  used: { label: k('Used'), cls: 'bg-primary/10 text-primary' },
  adjust: { label: k('Adjust'), cls: 'bg-warn-soft text-warn' },
};

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const supabase = await createServerSupabase();
  const [itemRes, movesRes, stockRes] = await Promise.all([
    supabase.from('item').select('*').eq('id', id).maybeSingle(),
    supabase.from('stock_movement').select('*').eq('item_id', id).eq('voided', false),
    supabase.from('item_stock').select('qty').eq('item_id', id).maybeSingle(),
  ]);
  const item = maybe(itemRes) as Item | null;
  if (!item) notFound();
  const moves = must(movesRes) as Movement[];

  const invoiceIds = moves.filter((m) => m.source_kind === 'invoice').map((m) => m.source_id!);
  const purchaseIds = moves.filter((m) => m.source_kind === 'purchase').map((m) => m.source_id!);
  const [invoices, purchases] = await Promise.all([
    invoiceIds.length ? supabase.from('invoice').select('id, doc_no').in('id', invoiceIds).then((r) => must(r)) : [],
    purchaseIds.length ? supabase.from('purchase').select('id, supplier_bill_no').in('id', purchaseIds).then((r) => must(r)) : [],
  ]);
  const ref = new Map<string, { href: string; label: string }>([
    ...invoices.map((i) => [i.id, { href: `/invoices/${i.id}`, label: i.doc_no }] as const),
    ...purchases.map((p) => [p.id, { href: `/purchases/${p.id}`, label: p.supplier_bill_no ? `${t('Bill')} ${p.supplier_bill_no}` : t('Purchase') }] as const),
  ]);
  const rows = withRunningBalance(moves.map((m) => ({ ...m, qty: Number(m.qty) })));
  const stock = Number((maybe(stockRes) as { qty: number } | null)?.qty ?? 0);
  // Only shop 1 open (app key): the list leaves out some movements, so a running balance would not match the real stock.
  const complete = Math.abs((rows.at(-1)?.balance ?? 0) - stock) < 0.0005;
  const low = Number(item.low_stock_qty) > 0 && stock <= Number(item.low_stock_qty);
  const tone = stock < 0 ? 'text-pay' : low ? 'text-warn' : 'text-foreground';

  return (
    <div className="space-y-4">
      <PageHeader title={item.name} back={{ href: '/items', label: t('Items') }}
        sub={<>{item.kind === 'product' ? t('Finished product') : t('Component')}{item.hsn ? `, HSN ${item.hsn}` : ''}, GST {item.gst_rate}%</>} />

      <section className="card grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <p className="text-muted-foreground">
          In stock: <strong className={`num block text-[2.4rem] leading-tight font-semibold ${tone}`}>{stock} {item.unit}</strong>
          {low && <span className="chip bg-warn-soft text-warn">{t('At or below warning level (')}{Number(item.low_stock_qty)})</span>}
        </p>
        <dl className="grid grid-cols-2 gap-3 sm:justify-self-end sm:text-right">
          {/* Product: sale rate is the one that matters. Component: purchase rate. */}
          {(item.kind === 'product' ? ['sale', 'purchase'] as const : ['purchase', 'sale'] as const).map((k, i) => {
            const p = Number(k === 'sale' ? item.sale_rate_paise : item.purchase_rate_paise);
            return (
              <div key={k} className={i === 0 ? 'rounded-xl bg-gold/10 px-3 py-2' : 'px-3 py-2 opacity-70'}>
                <dt className={`text-sm ${i === 0 ? 'font-semibold text-gold' : 'text-muted-foreground'}`}>{k === 'sale' ? t('Sale rate') : t('Purchase rate')}</dt>
                <dd className={`num font-semibold ${i === 0 ? 'text-xl' : ''}`}>{p ? formatINR(p) : '—'}</dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Record stock')}</h2>
        <StockEntryForm item={item} showOpening={moves.length === 0 && complete} />
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Stock register')}</h2>
        {rows.length === 0 ? (
          <Empty>{t('No entries yet. Start with Opening stock above.')}</Empty>
        ) : (
          <div className="overflow-x-auto rounded-[20px] border bg-card">
            <table className="table">
              <thead><tr><th>{t('Date')}</th><th>{t('Entry')}</th><th className="text-right">{t('In')}</th><th className="text-right">{t('Out')}</th>{complete && <th className="text-right">{t('Balance')}</th>}</tr></thead>
              <tbody>
                {[...rows].reverse().map((m) => {
                  const r = m.source_id ? ref.get(m.source_id) : undefined;
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{formatDate(m.date)}<div className="text-xs text-muted-foreground">{formatTime(m.created_at)}</div></td>
                      <td>
                        <span className={`chip ${KIND[m.kind].cls}`}>{t(KIND[m.kind].label)}</span>
                        <div className="mt-1 text-sm">{r ? <Link href={r.href} className="font-medium text-primary hover:underline">{r.label}</Link> : <span className="text-muted-foreground">{m.reason ?? ''}</span>}</div>
                      </td>
                      <td className="num text-right text-receive">{m.qty > 0 ? `+${m.qty}` : ''}</td>
                      <td className="num text-right text-pay">{m.qty < 0 ? `−${-m.qty}` : ''}</td>
                      {complete && <td className="num text-right font-semibold">{m.balance}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Item details')}</h2>
        <ItemForm item={item} />
        <DeleteButton action={deleteItem} id={item.id} label={t('Delete item')} redirectTo="/items" />
      </section>
    </div>
  );
}
