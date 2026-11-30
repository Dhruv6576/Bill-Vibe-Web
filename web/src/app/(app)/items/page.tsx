import Link from 'next/link';
import { must } from '@/lib/action';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Item } from '@/lib/types';

type Search = Promise<{ q?: string; kind?: string }>;

export default async function ItemsPage({ searchParams }: { searchParams: Search }) {
  const { q = '', kind = '' } = await searchParams;
  const supabase = await createServerSupabase();
  let query = supabase.from('item').select('*').is('deleted_at', null).order('name');
  if (q) query = query.ilike('name', `%${q}%`);
  if (kind === 'component' || kind === 'product') query = query.eq('kind', kind);
  const [items, stock] = await Promise.all([
    query.then((r) => must(r) as Item[]),
    supabase.from('item_stock').select('item_id, qty').then((r) => must(r) as { item_id: string; qty: number }[]),
  ]);
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));

  const tab = (k: string, label: string) => (
    <Link href={`/items?kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`btn ${kind === k ? 'btn-primary' : ''}`}>{label}</Link>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">Items & Stock</h1>
        <Link href="/items/new" className="btn btn-primary">+ New item</Link>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search items" className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3" />
        {kind && <input type="hidden" name="kind" value={kind} />}
        <button className="btn">Search</button>
      </form>
      <div className="flex flex-wrap gap-2">{tab('', 'All')}{tab('product', 'Products')}{tab('component', 'Components')}</div>

      {items.length === 0 ? (
        <p className="card">No items yet. Add your first item.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Item</th><th className="text-right">In stock</th></tr></thead>
            <tbody>
              {items.map((i) => {
                const n = qty.get(i.id) ?? 0;
                const low = Number(i.low_stock_qty) > 0 && n <= Number(i.low_stock_qty);
                return (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/items/${i.id}`} className="font-semibold text-blue-800">{i.name}</Link>
                      <div className="text-sm text-slate-500">{i.kind === 'product' ? 'Product' : 'Component'}{i.hsn ? ` · HSN ${i.hsn}` : ''}</div>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <span className={n < 0 ? 'font-bold text-red-700' : ''}>{n} {i.unit}</span>
                      {low && <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-sm font-semibold text-red-800">Low</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
