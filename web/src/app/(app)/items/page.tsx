import { search } from '@/lib/search';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader, SearchBox, Seg } from '@/components/kit';
import { must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Item } from '@/lib/types';
import { getT } from '@/lib/i18n/server';

type Search = Promise<{ q?: string; kind?: string; sort?: string }>;

export default async function ItemsPage({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const { q = '', kind = '', sort = '' } = await searchParams;
  const supabase = await createServerSupabase();
  let query = supabase.from('item').select('*').is('deleted_at', null).order('name');
  if (kind === 'component' || kind === 'product') query = query.eq('kind', kind);
  const [items, stock] = await Promise.all([
    query.then((r) => search(must(r) as Item[], q, (i) => [i.name, i.hsn])),
    supabase.from('item_stock').select('item_id, qty').then((r) => must(r) as { item_id: string; qty: number }[]),
  ]);
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));
  const n = (id: string) => qty.get(id) ?? 0;
  if (sort === 'low') items.sort((x, y) => n(x.id) - n(y.id));
  if (sort === 'high') items.sort((x, y) => n(y.id) - n(x.id));
  const href = (o: { kind?: string; sort?: string }) => `/items?${new URLSearchParams({ kind: o.kind ?? kind, sort: o.sort ?? sort, ...(q ? { q } : {}) })}`;
  const tab = (k: string, label: string) => ({ label, active: kind === k, href: href({ kind: k }) });
  const by = (s: string, label: string) => ({ label, active: sort === s, href: href({ sort: s }) });

  return (
    <div className="space-y-4">
      <PageHeader title={t('Items & Stock')}>
        <Link href="/items/new" className="btn btn-primary"><Plus aria-hidden />{t('New item')}</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Seg items={[tab('', t('All')), tab('product', t('Products')), tab('component', t('Components'))]} />
        <SearchBox q={q} placeholder={t('Search items')} keep={{ kind, sort }} />
        <Seg items={[by('', t('A to Z')), by('low', t('Lowest stock')), by('high', t('Most stock'))]} />
      </div>

      {items.length === 0 ? (
        <Empty action={!q && <Link href="/items/new" className="btn btn-primary"><Plus aria-hidden />{t('Add your first item')}</Link>}>
          {q ? t('No item matches “{q}”.', { q }) : t('No items yet. Add the products you sell and the components you buy.')}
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
                  <Meta>
                    <span>{i.kind === 'product' ? t('Product') : t('Component')}</span>
                    {i.kind === 'product'
                      ? Number(i.sale_rate_paise) > 0 && <span className="font-medium text-gold">{t('Sells at')} {formatINR(Number(i.sale_rate_paise))}</span>
                      : Number(i.purchase_rate_paise) > 0 && <span className="font-medium text-gold">{t('Buys at')} {formatINR(Number(i.purchase_rate_paise))}</span>}
                    {i.hsn && <span>HSN {i.hsn}</span>}
                  </Meta>
                </span>
                <span className="text-right">
                  <span className={`num block font-semibold whitespace-nowrap ${tone}`}>{n} {i.unit}</span>
                  {(low || n < 0) && <span className={`chip ${n < 0 ? 'bg-pay-soft text-pay' : 'bg-warn-soft text-warn'}`}>{n < 0 ? t('Below zero') : t('Low')}</span>}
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
