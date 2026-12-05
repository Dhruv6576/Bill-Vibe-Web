import { ArrowDownLeft, CircleCheck, PackagePlus, Plus, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CHART_COLORS, ColumnChart, Donut, KpiStrip, Legend, Panel, RankBars } from '@/components/charts';
import { must } from '@/lib/action';
import { lastMonths, shortINR, sumByMonth, topWithOthers } from '@/lib/dashboard';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime, monthRange } from '@/lib/month';
import { getShops } from '@/lib/queries';
import { getT } from '@/lib/i18n/server';
import type { T } from '@/lib/i18n';
import { safeShop, shopLabel } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { followUps } from '@/lib/followup';
import { reminderMessage, waLink } from '@/lib/receipt';
import { BellRing, Check, MessageCircle, Package } from 'lucide-react';
import { ActionButton } from '@/components/ActionButton';
import { dueWords } from '@/lib/incoming';
import { markParcelArrived } from './purchases/actions';
import { createServerSupabase } from '@/lib/supabase/server';

type Summary = {
  today_sales_paise: number; month_sales_paise: number; to_receive_paise: number; to_pay_paise: number;
  low_stock: { item_id: string; name: string; qty: number; unit: string }[];
  by_shop: { shop_id: number; today_sales_paise: number; month_sales_paise: number; to_receive_paise: number; to_pay_paise: number }[];
};
type Coming = {
  id: string; position: number; expected_date: string;
  purchase: { id: string; supplier_bill_no: string | null; party: { name: string }; all: { deleted_at: string | null }[] };
};
type Inv = { id: string; created_at: string; doc_no: string; date: string; total_paise: number; status: string; party: { name: string } };

function greeting(t: T): string {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  return h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening');
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  const t = await getT();
  const shop = safeShop((await searchParams).shop);
  const supabase = await createServerSupabase();
  const today = todayIST();
  const months = lastMonths(today, 6);
  const since = `${months[0]}-01`;
  const { from: monthFrom, to: monthTo } = monthRange(today.slice(0, 7));
  const q = <T,>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>) => Promise.resolve(p).then((r) => must(r as never) as T);

  // ?shop=1 or 2 shows one shop only; no shop = both together. Stock is shared, so it never filters.
  let dues = supabase.from('party_shop_balance').select('party_id, balance_paise').gt('balance_paise', 0);
  let ledger = supabase.from('party_ledger').select('party_id, kind, source_id, date, created_at, debit_paise, credit_paise').in('kind', ['invoice', 'opening', 'payment_in']);
  let invQ = supabase.from('invoice').select('id, created_at, doc_no, date, total_paise, status, party:party_id(name)').gte('date', since);
  let purQ = supabase.from('purchase').select('date, total_paise').is('deleted_at', null).gte('date', since);
  let lineQ = supabase.from('invoice_line').select('item_id, description, taxable_paise, invoice:invoice_id!inner(date, status, shop_id)')
    .gte('invoice.date', monthFrom).lt('invoice.date', monthTo).eq('invoice.status', 'active');
  let comingQ = supabase.from('purchase_parcel')
    .select('id, position, expected_date, purchase:purchase_id!inner(id, supplier_bill_no, party:party_id(name), all:purchase_parcel(deleted_at))')
    .is('arrived_on', null).is('deleted_at', null).is('purchase.deleted_at', null);
  let topQ = supabase.from(shop ? 'party_shop_balance' : 'party_balance').select('party_id, balance_paise').gt('balance_paise', 0);
  if (shop) {
    dues = dues.eq('shop_id', shop); ledger = ledger.eq('shop_id', shop); invQ = invQ.eq('shop_id', shop);
    purQ = purQ.eq('shop_id', shop); comingQ = comingQ.eq('purchase.shop_id', shop); lineQ = lineQ.eq('invoice.shop_id', shop); topQ = topQ.eq('shop_id', shop);
  }
  const [shopDues, followLedger, shops, summary, invoices, purchases, lines, allReceived, stock, items, balances, parties, coming] = await Promise.all([
    q<{ party_id: string; balance_paise: number }[]>(dues),
    q<{ party_id: string; kind: string; source_id: string | null; date: string; created_at: string; debit_paise: number; credit_paise: number }[]>(ledger),
    getShops(),
    q<Summary>(supabase.rpc('dashboard_summary', { p_today: today })),
    q<Inv[]>(invQ.order('date', { ascending: false }).order('seq', { ascending: false })),
    q<{ date: string; total_paise: number }[]>(purQ),
    q<{ item_id: string; description: string; taxable_paise: number }[]>(lineQ),
    q<{ amount_paise: number; shop_id: number }[]>(supabase.from('payment').select('amount_paise, shop_id').eq('direction', 'in').neq('mode', 'transfer').is('deleted_at', null).gte('date', monthFrom).lt('date', monthTo)),
    q<{ item_id: string; qty: number }[]>(supabase.from('item_stock').select('item_id, qty')),
    q<{ id: string; low_stock_qty: number }[]>(supabase.from('item').select('id, low_stock_qty').is('deleted_at', null)),
    q<{ party_id: string; balance_paise: number }[]>(topQ.order('balance_paise', { ascending: false }).limit(5)),
    q<{ id: string; name: string; phone: string | null }[]>(supabase.from('party').select('id, name, phone').is('deleted_at', null)),
    q<Coming[]>(comingQ.order('expected_date').order('position').limit(50)),
  ]);
  const received = shop ? allReceived.filter((p) => p.shop_id === shop) : allReceived;
  // Money figures for the chosen shop, or both together.
  const money = shop ? { ...summary, ...(summary.by_shop.find((b) => b.shop_id === shop) ?? { today_sales_paise: 0, month_sales_paise: 0, to_receive_paise: 0, to_pay_paise: 0 }) } : summary;
  const business = shops.find((s) => s.id === 1);
  if (!business) redirect('/settings');
  // "Shree Hari ₹X, H&D ₹Y" under each money figure.
  const split = (k: keyof Summary['by_shop'][number]) => shop ? undefined :
    shops.map((s) => `${shopLabel(s)} ${formatINR(Number(summary.by_shop.find((b) => b.shop_id === s.id)?.[k] ?? 0))}`).join(', ');

  // Sales vs purchases, last 6 months
  const active = invoices.filter((i) => i.status === 'active');
  const sales = sumByMonth(active.map((i) => ({ date: i.date, amount: Number(i.total_paise) })), months);
  const bought = sumByMonth(purchases.map((p) => ({ date: p.date, amount: Number(p.total_paise) })), months);
  const monthNames = months.map((m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }));
  const sixMonthSales = sales.reduce((s, v) => s + v, 0);

  // What sold this month (before GST)
  const byItem = new Map<string, number>();
  for (const l of lines) byItem.set(l.description, (byItem.get(l.description) ?? 0) + Number(l.taxable_paise));
  const sold = topWithOthers([...byItem].map(([label, value]) => ({ label, value })), 5)
    .map((s, i) => ({ ...s, color: CHART_COLORS[i % CHART_COLORS.length] }));
  const soldTotal = sold.reduce((s, v) => s + v.value, 0);

  // Stock health
  const qty = new Map(stock.map((s) => [s.item_id, Number(s.qty)]));
  let out = 0, low = 0, ok = 0;
  for (const it of items) {
    const n = qty.get(it.id) ?? 0;
    if (n <= 0) out++; else if (Number(it.low_stock_qty) > 0 && n <= Number(it.low_stock_qty)) low++; else ok++;
  }

  // Who owes most
  const partyById = new Map(parties.map((p) => [p.id, p]));
  const owes = balances.map((b) => ({ label: partyById.get(b.party_id)?.name ?? t('Party'), value: Number(b.balance_paise), href: `/parties/${b.party_id}`, sub: partyById.get(b.party_id)?.phone ?? undefined }));

  // Follow up: money due and no payment for 15 days or more.
  const dueByParty = new Map<string, number>();
  for (const d of shopDues) dueByParty.set(d.party_id, (dueByParty.get(d.party_id) ?? 0) + Number(d.balance_paise));
  const chase = followUps(followLedger, dueByParty, today).filter((f) => partyById.has(f.party_id));

  const receivedMonth = received.reduce((s, p) => s + Number(p.amount_paise), 0);
  const firstName = (business.contact_person ?? '').trim().split(/\s+/)[0] || business.name;
  const needs = summary.low_stock.length;

  return (
    <div className="space-y-4">
      {/* 1. Greeting band */}
      <section className="anim-rise relative isolate overflow-hidden rounded-[20px] border bg-gradient-to-br from-white via-[#FBF8F3] to-[#F4F1EA] px-6 py-5 sm:px-7 dark:from-[#1B1B19] dark:via-[#141413] dark:to-[#131311]">
        <div aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute -top-24 right-[18%] -z-10 size-72 rounded-full bg-gold-2/10 blur-3xl" />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="text-[clamp(1.6rem,2.4vw,2.1rem)] leading-tight font-semibold tracking-[-0.034em]">
              {greeting(t)}, <span className="font-script text-[1.18em] font-normal tracking-normal text-gold">{firstName}</span>
            </h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
              {needs > 0 ? (
                <><span className="grid size-5 place-items-center rounded-full bg-warn-soft text-warn"><TriangleAlert className="size-3" /></span>
                  <span><b className="text-foreground">{needs} {needs === 1 ? 'item is' : 'items are'}</b> running low.</span></>
              ) : (
                <><span className="grid size-5 place-items-center rounded-full bg-receive-soft text-receive"><CircleCheck className="size-3" /></span>
                  <span>{t('Stock is fine.')} {formatDate(today)}</span></>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/invoices/new" className="btn btn-gold h-10 rounded-full px-5 font-semibold"><Plus className="size-4" />{t('New invoice')}</Link>
            <Link href="/purchases/new" className="btn h-10"><PackagePlus className="size-4" />{t('Stock arrived')}</Link>
            <Link href="/payments?new=1&direction=in" className="btn h-10"><ArrowDownLeft className="size-4" />{t('Money received')}</Link>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="text-sm text-muted-foreground">{shop ? t('Showing one shop only') : t('Showing both shops together')}</span>
        <ShopFilter shops={shops} current={shop} href={(s) => (s ? `/?shop=${s}` : '/')} />
      </div>

      {/* Parcels on the way from suppliers, soonest first */}
      {coming.length > 0 && (
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><Package className="size-4 text-gold" aria-hidden />{t('Parcels coming')}</h2>
              <p className="text-sm text-muted-foreground">{t('Tick each parcel when it arrives.')}</p>
            </div>
            <span className="chip bg-hover-2 text-muted-foreground">{t('{n} on the way', { n: coming.length })}</span>
          </div>
          <div className="rows">
            {coming.slice(0, 8).map((c) => {
              const due = dueWords(today, c.expected_date);
              const total = c.purchase.all.filter((p) => !p.deleted_at).length;
              return (
                <div key={c.id} className="row">
                  <Link href={`/purchases/${c.purchase.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.purchase.party.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {total > 1 ? t('Parcel {n} of {total}', { n: c.position, total }) : t('1 parcel')}
                      {c.purchase.supplier_bill_no ? `, ${t('bill')} ${c.purchase.supplier_bill_no}` : ''}, {formatDate(c.expected_date)}
                    </span>
                  </Link>
                  <span className={`chip ${due.late ? 'bg-pay-soft text-pay' : due.text === 'Today' ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{t(due.text, { n: due.n })}</span>
                  <ActionButton action={markParcelArrived} id={c.id} label={t('Arrived')} icon={<Check className="size-4" />} />
                </div>
              );
            })}
          </div>
          {coming.length > 8 && <p className="text-sm text-muted-foreground">{t('{n} more parcels later.', { n: coming.length - 8 })}</p>}
        </section>
      )}

      {/* 2. Money */}
      <section className="space-y-3">
        <SectionTitle title={t('Your money')} sub={t('This month, and what is still open')} />
        <KpiStrip items={[
          { label: t('Sales this month'), value: formatINR(Number(money.month_sales_paise)), help: [split('month_sales_paise'), `${t('Today')} ${formatINR(Number(money.today_sales_paise))}`].filter(Boolean).join('. '), tone: 'gold', href: shop ? `/invoices?shop=${shop}` : '/invoices' },
          { label: t('Received this month'), value: formatINR(receivedMonth), help: shop ? undefined : shops.map((s) => `${shopLabel(s)} ${formatINR(received.filter((p) => p.shop_id === s.id).reduce((t, p) => t + Number(p.amount_paise), 0))}`).join(', '), tone: 'gain', href: shop ? `/payments?shop=${shop}` : '/payments' },
          { label: t('To receive'), value: formatINR(Number(money.to_receive_paise)), help: split('to_receive_paise'), href: '/reminders' },
          { label: t('To pay'), value: formatINR(Number(money.to_pay_paise)), help: split('to_pay_paise'), tone: 'loss', href: '/parties?kind=supplier' },
        ]} />
        {chase.length > 0 && (
          <section className="card space-y-3 border-warn/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-semibold"><BellRing className="size-4 text-warn" aria-hidden />{t('Follow up: no payment for 15 days or more')}</h2>
                <p className="text-sm text-muted-foreground">{t('{n} parties owe {amount} and have not paid lately.', { n: chase.length, amount: formatINR(chase.reduce((sum, f) => sum + f.due, 0)) })}</p>
              </div>
              <Link href="/reminders" className="btn">{t('See all')}</Link>
            </div>
            <div className="rows">
              {chase.slice(0, 6).map((f) => {
                const p = partyById.get(f.party_id)!;
                const wa = waLink(p.phone, reminderMessage({
                  party: p.name, duePaise: f.due, bills: 0, oldest: null, upiId: business.upi_id,
                  business: { name: business.name, phone: business.phone ?? null },
                }));
                return (
                  <div key={f.party_id} className="row">
                    <Link href={`/parties/${f.party_id}`} className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {f.paidBefore ? t('No payment for {days} days (last on {date})', { days: f.days, date: formatDate(f.since) }) : t('Never paid. First bill {days} days ago ({date})', { days: f.days, date: formatDate(f.since) })}
                      </span>
                    </Link>
                    <span className={`chip ${f.days > 60 ? 'bg-pay-soft text-pay' : f.days > 30 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{t('{n} days', { n: f.days })}</span>
                    <span className="num font-semibold whitespace-nowrap text-receive">{formatINR(f.due)}</span>
                    {wa ? (
                      <a href={wa} target="_blank" rel="noopener" aria-label={`Send WhatsApp reminder to ${p.name}`}
                        className="grid size-9 shrink-0 place-items-center rounded-full text-[#25D366] hover:bg-[#25D366]/15"><MessageCircle className="size-5" /></a>
                    ) : <Link href={`/parties/${f.party_id}`} className="shrink-0 text-xs text-muted-foreground underline">{t('Add mobile')}</Link>}
                  </div>
                );
              })}
            </div>
          </section>
        )}
        <div className="grid gap-4 xl:grid-cols-12">
          <Panel className="xl:col-span-7" title={t('Sales and purchases')} sub={<>{t('Last 6 months, with GST. Sales total')} <b className="text-foreground">{shortINR(sixMonthSales)}</b></>}
            action={<Legend items={[{ label: t('Sales'), color: CHART_COLORS[0] }, { label: t('Purchases'), color: CHART_COLORS[2] }]} />}>
            <ColumnChart labels={monthNames} series={[
              { name: t('Sales'), color: CHART_COLORS[0], values: sales },
              { name: t('Purchases'), color: CHART_COLORS[2], values: bought },
            ]} />
          </Panel>
          <Panel className="xl:col-span-5" title={t('What sold this month')} sub={t('By item, before GST')}>
            <Donut empty={t('Nothing to show yet.')} items={sold.map((s) => ({ ...s, href: s.label === 'Others' ? '/invoices' : undefined }))} centerLabel={t('Sold')} centerValue={shortINR(soldTotal)} format={shortINR} />
          </Panel>
        </div>
      </section>

      {/* 3. Parties and stock */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <SectionTitle title={t('Who owes you most')} sub={t('Open balances, largest first')} />
          <Panel className="flex-1" title={t('Top balances')} sub={<>{t('Total to receive')} <b className="text-foreground">{formatINR(Number(money.to_receive_paise))}</b></>}
            action={<Link href="/parties?kind=customer" className="text-xs font-semibold text-gold hover:underline">{t('All parties')}</Link>}>
            <RankBars items={owes} empty={t('Nobody owes you money right now.')} />
          </Panel>
        </div>
        <div className="flex flex-col gap-3">
          <SectionTitle title={t('Stock health')} sub={t('{n} items', { n: items.length })} />
          <Panel className="flex-1" title={t('Items by stock level')} sub={t('Tap a row to see the list')}
            action={<Link href="/items" className="text-xs font-semibold text-gold hover:underline">{t('All items')}</Link>}>
            <Donut empty={t('Nothing to show yet.')} centerLabel={t('Items')} centerValue={String(items.length)} format={(v) => String(v)} items={[
              { label: t('Out of stock'), value: out, color: '#EE6B63', href: '/items' },
              { label: t('Running low'), value: low, color: '#E0BD7E', href: '/items' },
              { label: t('Healthy'), value: ok, color: '#7BC596', href: '/items' },
            ]} />
          </Panel>
        </div>
      </section>

      {/* 4. Recent invoices */}
      <section className="space-y-3">
        <SectionTitle title={t('Recent invoices')} sub={t('The latest bills you made')} action={<Link href="/invoices" className="text-xs font-semibold text-gold hover:underline">{t('View all')}</Link>} />
        <div className="overflow-hidden rounded-[20px] border bg-card">
          {invoices.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <p className="text-muted-foreground">{t('No invoices yet.')}</p>
              <Link href="/invoices/new" className="btn btn-gold rounded-full px-5 font-semibold"><Plus className="size-4" />{t('Make the first invoice')}</Link>
            </div>
          ) : (
            <table className="table">
              <thead><tr><th>{t('Party')}</th><th className="hidden sm:table-cell">{t('Invoice')}</th><th className="hidden sm:table-cell">{t('Date')}</th><th className="text-right">{t('Amount')}</th></tr></thead>
              <tbody>
                {invoices.slice(0, 6).map((r) => (
                  <tr key={r.id} className="relative">
                    <td className="font-semibold">
                      <Link href={`/invoices/${r.id}`} className="after:absolute after:inset-0">{r.party.name}</Link>
                      <div className="text-xs font-normal text-muted-foreground sm:hidden">{r.doc_no}</div>
                    </td>
                    <td className="hidden text-muted-foreground sm:table-cell">{r.doc_no}</td>
                    <td className="hidden text-muted-foreground sm:table-cell">{formatDate(r.date)}, {formatTime(r.created_at)}</td>
                    <td className="num text-right font-semibold">
                      {r.status === 'cancelled' ? <span className="chip bg-pay-soft text-pay">{t('Cancelled')}</span> : formatINR(Number(r.total_paise))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
