import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, MonthNav, PageHeader, SearchBox } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { getShops } from '@/lib/queries';
import { getT } from '@/lib/i18n/server';

type Row = { id: string; shop_id: number; created_at: string; supplier_bill_no: string | null; date: string; total_paise: number; party: { name: string } };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string; shop?: string }> }) {
  const t = await getT();
  const params = await searchParams;
  const q = params.q ?? '';
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const shop = safeShop(params.shop);
  const supabase = await createServerSupabase();
  let query = supabase.from('purchase').select('id, shop_id, created_at, supplier_bill_no, date, total_paise, party:party_id!inner(name)')
    .is('deleted_at', null).gte('date', from).lt('date', to);
  if (shop) query = query.eq('shop_id', shop);
  const [rows, shops] = await Promise.all([query.order('date', { ascending: false }).then((r) => must(r) as unknown as Row[]), getShops()]);
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const sp = (patch: Record<string, string | undefined>) =>
    `/purchases?${new URLSearchParams(Object.entries({ month, q: q || undefined, shop: shop ? String(shop) : undefined, ...patch }).filter(([, v]) => v) as [string, string][])}`;
  const needle = q.toLowerCase();
  const filtered = q ? rows.filter((r) => r.party.name.toLowerCase().includes(needle) || (r.supplier_bill_no ?? '').toLowerCase().includes(needle)) : rows;
  const total = filtered.reduce((s, r) => s + Number(r.total_paise), 0);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Purchases')} sub={t('Stock that arrived from suppliers')}>
        <Link href="/purchases/new" className="btn btn-primary"><Plus aria-hidden />{t('New purchase')}</Link>
      </PageHeader>

      <ShopFilter shops={shops} current={shop} href={(s) => sp({ shop: s })} />
      <div className="flex flex-wrap items-center gap-3">
        <MonthNav month={month} path="/purchases" keep={{ q, shop: shop ? String(shop) : undefined }} />
        <SearchBox q={q} placeholder={t('Search supplier or bill no.')} keep={{ month, shop: shop ? String(shop) : undefined }} />
      </div>

      <div className="card flex items-baseline justify-between py-3 sm:py-4">
        <span className="text-muted-foreground">{filtered.length} {filtered.length === 1 ? 'purchase' : 'purchases'}</span>
        <span><span className="text-muted-foreground">{t('Total')} </span><strong className="num text-lg">{formatINR(total)}</strong></span>
      </div>

      {filtered.length === 0 ? (
        <Empty action={!q && <Link href="/purchases/new" className="btn btn-primary"><Plus aria-hidden />{t('New purchase')}</Link>}>
          {q ? t('No purchase matches “{q}” in this month.', { q }) : t('No purchases in this month.')}
        </Empty>
      ) : (
        <div className="rows">
          {filtered.map((r) => (
            <Link key={r.id} href={`/purchases/${r.id}`} className="row">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.party.name}</span>
                <Meta><ShopTag shop={shopById.get(r.shop_id)} /><span className="whitespace-nowrap">{formatDate(r.date)}</span><span className="whitespace-nowrap">{formatTime(r.created_at)}</span>{r.supplier_bill_no && <span>{t('Bill')} {r.supplier_bill_no}</span>}</Meta>
              </span>
              <span className="num font-semibold whitespace-nowrap">{formatINR(Number(r.total_paise))}</span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
