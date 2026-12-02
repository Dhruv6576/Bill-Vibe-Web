import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader, SearchBox, Seg } from '@/components/kit';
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
  const tab = (k: string, label: string) => ({ label, active: kind === k, href: `/items?kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}` });

  return (
    <div className="space-y-4">
      <PageHeader title="Items & Stock">
        <Link href="/items/new" className="btn btn-primary"><Plus aria-hidden />New item</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Seg items={[tab('', 'All'), tab('product', 'Products'), tab('component', 'Components')]} />
        <SearchBox q={q} placeholder="Search items" keep={{ kind }} />
      </div>

      {items.length === 0 ? (
        <Empty action={!q && <Link href="/items/new" className="btn btn-primary"><Plus aria-hidden />Add your first item</Link>}>
          {q ? `No item matches “${q}”.` : 'No items yet. Add the products you sell and the components you buy.'}
        </Empty>
      ) : (
        <div className="rows">
          {items.map((i) => {
            const n = qty.get(i.id) ?? 0;
            const low = Number(i.low_stock_qty) > 0 && n <= Number(i.low_stock_qty);
            const tone = n < 0 ? 'text-pay' : low ? 'text-warn' : '';
            return (
              <Link key={i.id} href={`/items/${i.id}`} className="row">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{i.name}</span>
                  <Meta><span>{i.kind === 'product' ? 'Product' : 'Component'}</span>{i.hsn && <span>HSN {i.hsn}</span>}</Meta>
                </span>
                <span className="text-right">
                  <span className={`num block font-semibold whitespace-nowrap ${tone}`}>{n} {i.unit}</span>
                  {(low || n < 0) && <span className={`chip ${n < 0 ? 'bg-pay-soft text-pay' : 'bg-warn-soft text-warn'}`}>{n < 0 ? 'Below zero' : 'Low'}</span>}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
