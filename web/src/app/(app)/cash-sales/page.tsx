import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/ActionButton';
import { OutboxList } from '@/components/Offline';
import { CashSaleForm, type SaleItem } from '@/components/MoneyForms';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/kit';
import { ProofButton } from '@/components/ProofButton';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTime, monthRange, safeMonth } from '@/lib/month';
import { getShops, proofCounts } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { deleteCashSale } from '../payments/actions';

type Row = { id: string; shop_id: number; created_at: string; date: string; amount_paise: number; mode: string; note: string | null; qty: number | null; item: { name: string; unit: string } | null };
const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank transfer', cheque: 'Cheque' };

// Money from one-time customers who are not parties. Only money: stock does not change.
export default async function CashSalesPage({ searchParams }: { searchParams: Promise<{ month?: string; shop?: string }> }) {
  const t = await getT();
  const params = await searchParams;
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const shop = safeShop(params.shop);
  const supabase = await createServerSupabase();
  let query = supabase.from('cash_sale').select('id, shop_id, created_at, date, amount_paise, mode, note, qty, item:item_id(name, unit)').is('deleted_at', null).gte('date', from).lt('date', to);
  if (shop) query = query.eq('shop_id', shop);
  const [rows, shops, items] = await Promise.all([
    query.order('date', { ascending: false }).order('created_at', { ascending: false }).then((r) => must(r) as unknown as Row[]),
    getShops(),
    supabase.from('item').select('id, name, unit, sale_rate_paise').is('deleted_at', null).eq('kind', 'product').order('name').then((r) => must(r) as SaleItem[]),
  ]);
  const proofs = await proofCounts('cash_sale', rows.map((r) => r.id));
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const total = rows.reduce((s, r) => s + Number(r.amount_paise), 0);
  const byMode = [...rows.reduce((m, r) => m.set(r.mode, (m.get(r.mode) ?? 0) + Number(r.amount_paise)), new Map<string, number>())];

  return (
    <div className="space-y-4">
      <PageHeader title={t('Cash sales')} sub={t('Money from customers who are not parties, like a walk-in buying 2 SMPS. Stock does not change.')} />

      {/* Folded until tapped, so the list is on screen too (phones especially). */}
      <details className="group space-y-3">
        <summary className="btn btn-primary w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden">
          <Plus aria-hidden />{t('Add a cash sale')}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3"><CashSaleForm shops={shops} items={items} /></div>
      </details>

      <div className="toolbar">
        <ShopFilter shops={shops} current={shop} href={(s) => `/cash-sales?month=${month}${s ? `&shop=${s}` : ''}`} />
        <MonthNav month={month} path="/cash-sales" keep={{ shop: shop ? String(shop) : undefined }} />
      </div>

      <div className="card space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground">{t('Month total')}</span>
          <strong className="num text-xl text-receive">{formatINR(total)}</strong>
        </div>
        {byMode.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {byMode.map(([m, v]) => <span key={m} className="chip bg-hover-2 text-foreground">{t(MODE[m] ?? m)} <span className="num">{formatINR(v)}</span></span>)}
          </div>
        )}
      </div>

      <OutboxList kind="cash_sale" />
      {rows.length === 0 ? <Empty>{t('No cash sales in this month.')}</Empty> : (
        <div className="rows">
          {rows.map((r) => (
            <div key={r.id} className="row flex-wrap">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.item ? `${r.item.name} × ${Number(r.qty)} ${r.item.unit}` : r.note || t('Cash sale')}</span>
                {r.item && r.note && <span className="block truncate text-sm text-muted-foreground">{r.note}</span>}
                <Meta><ShopTag shop={shopById.get(r.shop_id)} /><span className="whitespace-nowrap">{formatDate(r.date)}</span><span className="whitespace-nowrap">{formatTime(r.created_at)}</span><span>{t(MODE[r.mode] ?? r.mode)}</span></Meta>
              </span>
              <span className="num font-semibold whitespace-nowrap text-receive">{formatINR(Number(r.amount_paise))}</span>
              <span className="row-actions">
                <ProofButton kind="cash_sale" id={r.id} count={proofs.get(r.id) ?? 0} />
                <ActionButton action={deleteCashSale} id={r.id} label={t('Delete')} danger confirm={t('Delete this cash sale?')} iconOnly icon={<Trash2 aria-hidden />} />
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
