import { Download, FileSpreadsheet } from 'lucide-react';
import Link from 'next/link';
import { RankBars } from '@/components/charts';
import { MonthNav, PageHeader, Stat } from '@/components/kit';
import { shopLabel } from '@/components/Shop';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { k } from '@/lib/i18n';
import { getT } from '@/lib/i18n/server';
import { monthLabel, monthRange, safeMonth } from '@/lib/month';
import { getShops } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { loadReportData } from '@/reports/data';
import { gstr3b } from '@/reports/gstr';
import { gstOnly } from '@/reports/sheets';

// Your own files: both shops, everything.
const OWN = [
  ['sales', k('Sales register')],
  ['purchases', k('Purchase register')],
  ['gstr3b', k('GSTR-3B summary')],
  ['stock', k('Stock summary (today)')],
  ['expenses', k('Expenses')],
] as const;

type Money = { amount_paise: number; shop_id: number };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const t = await getT();
  const month = safeMonth((await searchParams).month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const range = <Q extends { gte: (c: string, v: string) => Q; lt: (c: string, v: string) => Q }>(q: Q) => q.gte('date', from).lt('date', to);
  const [data, shops, payIn, payOut, cash, workerPay, dues] = await Promise.all([
    loadReportData(month),
    getShops(),
    range(supabase.from('payment').select('amount_paise, shop_id').eq('direction', 'in').neq('mode', 'transfer').is('deleted_at', null)).then((r) => must(r) as Money[]),
    range(supabase.from('payment').select('amount_paise, shop_id').eq('direction', 'out').neq('mode', 'transfer').is('deleted_at', null)).then((r) => must(r) as Money[]),
    range(supabase.from('cash_sale').select('amount_paise, shop_id').is('deleted_at', null)).then((r) => must(r) as Money[]),
    range(supabase.from('worker_payment').select('amount_paise, shop_id').is('deleted_at', null)).then((r) => must(r) as Money[]),
    supabase.from('party_shop_balance').select('shop_id, balance_paise').then((r) => must(r) as { shop_id: number; balance_paise: number }[]),
  ]);

  const gd = gstOnly(data);
  const g = gstr3b(gd.invoices, gd.purchases);
  const tax = (x: typeof g.net) => x.cgst + x.sgst + x.igst;
  const active = data.invoices.filter((i) => i.status === 'active');
  const sum = (rows: Money[], id: number) => rows.filter((r) => (r.shop_id ?? 1) === id).reduce((s, r) => s + Number(r.amount_paise), 0);

  // One column per shop, plus the total.
  const col = (id: number) => {
    const sales = active.filter((i) => (i.shop_id ?? 1) === id).reduce((s, i) => s + Number(i.total_paise), 0);
    const bills = active.filter((i) => (i.shop_id ?? 1) === id).length;
    const purchases = data.purchases.filter((p) => !p.deleted && (p.shop_id ?? 1) === id).reduce((s, p) => s + Number(p.total_paise), 0);
    const expenses = data.expenses.filter((e) => (e.shop_id ?? 1) === id && !e.category.startsWith('Worker')).reduce((s, e) => s + Number(e.amount_paise), 0);
    const received = sum(payIn, id);
    const cashSales = sum(cash, id);
    const paid = sum(payOut, id);
    const workers = sum(workerPay, id);
    const owed = dues.filter((d) => d.shop_id === id);
    return {
      sales, bills, cashSales, received, paid, purchases, expenses, workers,
      left: received + cashSales - paid - expenses - workers,
      toReceive: owed.filter((d) => d.balance_paise > 0).reduce((s, d) => s + Number(d.balance_paise), 0),
      toPay: -owed.filter((d) => d.balance_paise < 0).reduce((s, d) => s + Number(d.balance_paise), 0),
    };
  };
  const cols = shops.map((s) => ({ shop: s, ...col(s.id) }));
  const total = Object.fromEntries(Object.keys(cols[0] ?? {}).filter((key) => key !== 'shop')
    .map((key) => [key, cols.reduce((s, c) => s + Number(c[key as keyof typeof c]), 0)])) as Record<string, number>;
  const ROWS: [string, string, string, string?][] = [
    ['sales', k('Sales (invoices, with GST)'), ''],
    ['bills', k('Invoices made'), 'count'],
    ['cashSales', k('Cash sales'), 'in'],
    ['received', k('Money received from parties'), 'in'],
    ['paid', k('Money paid to parties'), 'out'],
    ['purchases', k('Purchases (with GST)'), ''],
    ['expenses', k('Expenses'), 'out'],
    ['workers', k('Worker salary and advances'), 'out'],
    ['left', k('Money left this month'), 'total', k('Received + cash sales − paid − expenses − worker pay')],
    ['toReceive', k('To receive today (all months)'), 'in'],
    ['toPay', k('To pay today (all months)'), 'out'],
  ];
  const tone = (kind: string, v: number) => kind === 'total' ? (v < 0 ? 'text-pay' : 'text-receive') : kind === 'in' ? 'text-receive' : kind === 'out' ? 'text-pay' : '';
  const show = (kind: string, v: number) => (kind === 'count' ? String(v) : formatINR(v));

  // Best customers and best-selling items this month.
  const byParty = new Map<string, number>();
  for (const i of active) byParty.set(i.party_name, (byParty.get(i.party_name) ?? 0) + Number(i.total_paise));
  const byItem = new Map<string, { value: number; qty: number; unit: string }>();
  for (const l of active.flatMap((i) => i.lines)) {
    const cur = byItem.get(l.description) ?? { value: 0, qty: 0, unit: l.unit };
    byItem.set(l.description, { value: cur.value + Number(l.taxable_paise), qty: cur.qty + Number(l.qty), unit: l.unit });
  }
  const topParties = [...byParty].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }));
  const topItems = [...byItem].sort((a, b) => b[1].value - a[1].value).slice(0, 8).map(([label, v]) => ({ label, value: v.value, sub: `${+v.qty.toFixed(3)} ${v.unit}` }));
  const byCategory = new Map<string, number>();
  for (const e of data.expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + Number(e.amount_paise));
  const topCosts = [...byCategory].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }));
  const gstShop = shops.find((s) => s.gst_registered);

  return (
    <div className="space-y-5">
      <PageHeader title={t('Reports')} sub={t('Everything for the month, and the Excel file for your CA')} />
      <MonthNav month={month} path="/reports" />

      {/* Month at a glance, per shop */}
      <section className="space-y-3">
        <h2 className="section-title">{t('{month} at a glance', { month: monthLabel(month) })}</h2>
        {/* Phones: total on the right, each shop's figure underneath (the table does not fit). */}
        <ul className="rows md:hidden">
          {ROWS.map(([key, label, kind, hint]) => {
            const all = cols.length > 1 ? total[key] : Number(cols[0]?.[key as keyof (typeof cols)[number]] ?? 0);
            return (
              <li key={key} className={`px-3 py-2.5 ${kind === 'total' ? 'bg-muted/40' : ''}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={kind === 'total' ? 'font-semibold' : ''}>{t(label)}</span>
                  <span className={`num font-semibold whitespace-nowrap ${tone(kind, all)}`}>{show(kind, all)}</span>
                </div>
                {cols.length > 1 && (
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    {cols.map((c) => <span key={c.shop.id}>{shopLabel(c.shop)} {show(kind, Number(c[key as keyof typeof c]))}</span>)}
                  </div>
                )}
                {hint && <div className="mt-0.5 text-xs text-muted-foreground">{t(hint)}</div>}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-2xl border bg-card md:block">
          <table className="table min-w-[520px]">
            <thead><tr><th>{t('What')}</th>{cols.map((c) => <th key={c.shop.id} className="text-right">{shopLabel(c.shop)}</th>)}{cols.length > 1 && <th className="text-right">{t('Total')}</th>}</tr></thead>
            <tbody>
              {ROWS.map(([key, label, kind, hint]) => (
                <tr key={key} className={kind === 'total' ? 'bg-muted/40 font-semibold' : ''}>
                  <td>{t(label)}{hint && <span className="block text-xs font-normal text-muted-foreground">{t(hint)}</span>}</td>
                  {cols.map((c) => <td key={c.shop.id} className={`num text-right ${tone(kind, Number(c[key as keyof typeof c]))}`}>{show(kind, Number(c[key as keyof typeof c]))}</td>)}
                  {cols.length > 1 && <td className={`num text-right font-semibold ${tone(kind, total[key])}`}>{show(kind, total[key])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card space-y-3"><h2 className="font-semibold">{t('Best customers')}</h2><RankBars items={topParties} empty={t('No sales this month.')} /></div>
        <div className="card space-y-3"><h2 className="font-semibold">{t('Best-selling items')}</h2><RankBars items={topItems} empty={t('No sales this month.')} /></div>
        <div className="card space-y-3"><h2 className="font-semibold">{t('Where the money went')}</h2><RankBars items={topCosts} empty={t('No expenses this month.')} /></div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('GST for')} {monthLabel(month)}{gstShop ? ` · ${shopLabel(gstShop)}` : ''}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label={t('GST on sales')}>{formatINR(tax(g.outward))}</Stat>
          <Stat label={t('GST credit (ITC)')}>{formatINR(tax(g.itc))}</Stat>
          <Stat label={tax(g.net) >= 0 ? t('GST to pay') : t('GST credit left')} tone={tax(g.net) >= 0 ? 'text-pay' : 'text-receive'}>{formatINR(Math.abs(tax(g.net)))}</Stat>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Excel for your CA')}</h2>
        <a href={`/api/export/all?month=${month}`} className="flex items-center gap-4 rounded-xl bg-primary p-4 text-white hover:bg-primary/90">
          <FileSpreadsheet className="size-8 shrink-0" aria-hidden />
          <span className="flex-1">
            <span className="block text-lg font-semibold">{t('CA file: {shop} invoices', { shop: gstShop ? shopLabel(gstShop) : 'GST shop' })}</span>
            <span className="text-primary-foreground/80">{t('Only {shop} invoices for {month}: sales register, items sold and GSTR-1. Nothing from the other shop, no expenses.', { shop: gstShop ? shopLabel(gstShop) : 'GST shop', month: monthLabel(month) })}</span>
          </span>
          <Download className="size-6" aria-hidden />
        </a>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Your own Excel files (both shops)')}</h2>
        <div className="rows">
          {OWN.map(([key, label]) => (
            <a key={key} href={`/api/export/${key}?month=${month}`} className="row">
              <FileSpreadsheet className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex-1 font-medium">{t(label)}</span>
              <Download className="size-5 text-muted-foreground" aria-hidden />
            </a>
          ))}
          <Link href="/settings" className="row">
            <FileSpreadsheet className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="flex-1 font-medium">{t('Full backup (everything, all months)')}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
