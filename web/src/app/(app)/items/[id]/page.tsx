import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteButton } from '@/components/DeleteButton';
import { StockEntryForm } from '@/components/StockEntryForm';
import { maybe, must } from '@/lib/action';
import { withRunningBalance } from '@/lib/register';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Item, Movement } from '@/lib/types';
import { deleteItem } from '../actions';
import { ItemForm } from '../ItemForm';

const KIND_LABEL: Record<Movement['kind'], string> = {
  opening: 'Opening', purchase: 'Purchase', sale: 'Sale', made: 'Made', used: 'Used', adjust: 'Adjust',
};

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const item = maybe(await supabase.from('item').select('*').eq('id', id).maybeSingle()) as Item | null;
  if (!item) notFound();

  const moves = must(await supabase.from('stock_movement').select('*').eq('item_id', id).eq('voided', false)) as Movement[];
  const invoiceIds = moves.filter((m) => m.source_kind === 'invoice').map((m) => m.source_id!);
  const purchaseIds = moves.filter((m) => m.source_kind === 'purchase').map((m) => m.source_id!);
  const [invoices, purchases] = await Promise.all([
    invoiceIds.length ? supabase.from('invoice').select('id, doc_no').in('id', invoiceIds).then((r) => must(r)) : [],
    purchaseIds.length ? supabase.from('purchase').select('id, supplier_bill_no').in('id', purchaseIds).then((r) => must(r)) : [],
  ]);
  const ref = new Map<string, { href: string; label: string }>([
    ...invoices.map((i) => [i.id, { href: `/invoices/${i.id}`, label: i.doc_no }] as const),
    ...purchases.map((p) => [p.id, { href: `/purchases/${p.id}`, label: p.supplier_bill_no ? `Bill ${p.supplier_bill_no}` : 'Purchase' }] as const),
  ]);
  const rows = withRunningBalance(moves.map((m) => ({ ...m, qty: Number(m.qty) })));
  const stock = rows.at(-1)?.balance ?? 0;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/items" className="text-blue-800">← Items</Link>
        <h1 className="page-title mt-2">{item.name}</h1>
        <p className="text-xl">In stock: <strong className={stock < 0 ? 'text-red-700' : ''}>{stock} {item.unit}</strong></p>
      </div>

      <StockEntryForm item={item} showOpening={moves.length === 0} />

      <section className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-0 text-lg font-bold">Stock register</h2>
        {rows.length === 0 ? (
          <p className="p-4">No entries yet. Start with Opening stock.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th className="text-right">In</th><th className="text-right">Out</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              {rows.map((m) => {
                const r = m.source_id ? ref.get(m.source_id) : undefined;
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{m.date}</td>
                    <td>{KIND_LABEL[m.kind]}</td>
                    <td>{r ? <Link href={r.href} className="text-blue-800">{r.label}</Link> : m.reason ?? ''}</td>
                    <td className="text-right">{m.qty > 0 ? m.qty : ''}</td>
                    <td className="text-right">{m.qty < 0 ? -m.qty : ''}</td>
                    <td className="text-right font-semibold">{m.balance}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Item details</h2>
        <ItemForm item={item} />
        <DeleteButton action={deleteItem} id={item.id} label="Delete item" redirectTo="/items" />
      </section>
    </div>
  );
}
