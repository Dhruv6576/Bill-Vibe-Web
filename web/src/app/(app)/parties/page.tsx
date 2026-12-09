import { search } from '@/lib/search';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Balance } from '@/components/Balance';
import { Empty, Meta, PageHeader, SearchBox, Seg } from '@/components/kit';
import { must } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { getShops } from '@/lib/queries';
import { safeShop } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';

type Search = Promise<{ q?: string; kind?: string; sort?: string; shop?: string }>;

export default async function PartiesPage({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const { q = '', kind = '', sort = '', shop: rawShop } = await searchParams;
  const shop = safeShop(rawShop);
  const supabase = await createServerSupabase();
  let query = supabase.from('party').select('*').is('deleted_at', null).order('name');
  if (kind === 'customer' || kind === 'supplier') query = query.in('kind', [kind, 'both']);
  // One shop: that shop's balance only. Both: the total.
  const balQ = shop ? supabase.from('party_shop_balance').select('party_id, balance_paise').eq('shop_id', shop) : supabase.from('party_balance').select('party_id, balance_paise');
  const [parties, balances, shops] = await Promise.all([
    query.then((r) => search(must(r) as Party[], q, (p) => [p.name, p.nickname, p.phone, p.gstin])),
    balQ.then((r) => must(r) as { party_id: string; balance_paise: number }[]),
    getShops(),
  ]);
  const bal = new Map(balances.map((b) => [b.party_id, Number(b.balance_paise)]));
  const b = (id: string) => bal.get(id) ?? 0;
  if (sort === 'receive') parties.sort((x, y) => b(y.id) - b(x.id));
  if (sort === 'pay') parties.sort((x, y) => b(x.id) - b(y.id));
  const shown = parties.map((p) => b(p.id));
  const receive = shown.filter((b) => b > 0).reduce((s, b) => s + b, 0);
  const pay = -shown.filter((b) => b < 0).reduce((s, b) => s + b, 0);
  const href = (o: { kind?: string; sort?: string; shop?: string | null }) => {
    const s = o.shop === undefined ? rawShop : o.shop ?? undefined;
    return `/parties?${new URLSearchParams({ kind: o.kind ?? kind, sort: o.sort ?? sort, ...(q ? { q } : {}), ...(s && safeShop(s) ? { shop: s } : {}) })}`;
  };
  const tab = (k: string, label: string) => ({ label, active: kind === k, href: href({ kind: k }) });
  const by = (s: string, label: string) => ({ label, active: sort === s, href: href({ sort: s }) });

  return (
    <div className="space-y-4">
      <PageHeader title={t('Parties')} sub={t('Customers and suppliers')}>
        <Link href="/parties/new" className="btn btn-primary"><Plus aria-hidden />{t('New party')}</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Seg items={[tab('', t('All')), tab('customer', t('Customers')), tab('supplier', t('Suppliers'))]} />
        <SearchBox q={q} placeholder={t('Search parties')} keep={{ kind, sort, ...(shop ? { shop: String(shop) } : {}) }} />
        <Seg items={[by('', t('A to Z')), by('receive', t('Owes you most')), by('pay', t('You owe most'))]} />
        <ShopFilter shops={shops} current={shop} href={(s) => href({ shop: s ?? null })} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">{t('To receive')}</div>
          <div className="num text-lg font-semibold text-receive">{formatINR(receive)}</div>
        </div>
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">{t('To pay')}</div>
          <div className="num text-lg font-semibold text-pay">{formatINR(pay)}</div>
        </div>
      </div>

      {parties.length === 0 ? (
        <Empty action={!q && <Link href="/parties/new" className="btn btn-primary"><Plus aria-hidden />{t('Add a party')}</Link>}>
          {q ? t('No party matches “{q}”.', { q }) : t('No parties yet. Add your customers and suppliers.')}
        </Empty>
      ) : (
        <div className="rows">
          {parties.map((p) => (
            <Link key={p.id} href={shop ? `/parties/${p.id}?shop=${shop}` : `/parties/${p.id}`} className="row">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/8 font-semibold text-primary" aria-hidden>
                {p.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <Meta>{p.phone && <span>{p.phone}</span>}<span>{p.gstin ?? t('No GSTIN')}</span></Meta>
              </span>
              <span className="num text-right whitespace-nowrap"><Balance paise={bal.get(p.id) ?? 0} stacked /></span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
