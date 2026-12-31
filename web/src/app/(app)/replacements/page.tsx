import { Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { Balance } from '@/components/Balance';
import { CHART_COLORS, ColumnChart, Donut, KpiStrip, Legend, Panel, RankBars } from '@/components/charts';
import { Empty, Meta, PageHeader, Seg } from '@/components/kit';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { getT } from '@/lib/i18n/server';
import { formatDate, shiftMonth } from '@/lib/month';
import { PERIOD_LABEL, PERIODS, periodRange, safePeriod } from '@/lib/period';
import { getShops } from '@/lib/queries';
import { analyse, lineTotal, type Rep, type RepLine } from '@/lib/replacement';
import { createServerSupabase } from '@/lib/supabase/server';
import { deleteReplacement } from '../payments/actions';

type Search = Promise<{ period?: string; from?: string; to?: string; shop?: string }>;
type Row = { id: string; shop_id: number; date: string; created_at: string; amount_paise: number; note: string | null; lines: RepLine[]; party: { id: string; name: string } };

const pct = (r: number | null) => (r === null ? '—' : `${(Math.round(r * 1000) / 10).toString()}%`);
const pcs = (n: number) => String(Math.round(n * 100) / 100);
const monthShort = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });

export default async function ReplacementsPage({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const sp = await searchParams;
  const today = todayIST();
  const period = safePeriod(sp.period, 'fy');
  const { from, to } = periodRange(period, today, sp);
  const shop = safeShop(sp.shop);
  const supabase = await createServerSupabase();

  let q = supabase.from('replacement').select('id, shop_id, date, created_at, amount_paise, note, lines, party:party_id!inner(id, name)')
    .is('deleted_at', null).gte('date', from).lte('date', to);
  if (shop) q = q.eq('shop_id', shop);
  const [rows, shops] = await Promise.all([
    q.order('date', { ascending: false }).order('created_at', { ascending: false }).then((r) => must(r) as unknown as Row[]),
    getShops(),
  ]);

  // Pieces sold in the same period, only for the parties and items that had replacements (keeps the read small).
  const partyIds = [...new Set(rows.map((r) => r.party.id))];
  const itemIds = [...new Set(rows.flatMap((r) => r.lines.map((l) => l.item_id)))];
  const sold: { party_id: string; item_id: string | null; qty: number }[] = [];
  if (partyIds.length) {
    for (let at = 0; ; at += 1000) {
      let s = supabase.from('invoice_line').select('item_id, qty, invoice:invoice_id!inner(party_id, date, status, shop_id)')
        .in('item_id', itemIds).in('invoice.party_id', partyIds).eq('invoice.status', 'active').gte('invoice.date', from).lte('invoice.date', to);
      if (shop) s = s.eq('invoice.shop_id', shop);
      const page = must(await s.order('id').range(at, at + 999)) as unknown as { item_id: string | null; qty: number; invoice: { party_id: string } }[];
      sold.push(...page.map((l) => ({ party_id: l.invoice.party_id, item_id: l.item_id, qty: Number(l.qty) })));
      if (page.length < 1000) break;
    }
  }

  // What each party owes now, shown next to the name in the list.
  const balances = new Map(partyIds.length
    ? (must(await supabase.from('party_balance').select('party_id, balance_paise').in('party_id', partyIds)) as { party_id: string; balance_paise: number }[]).map((b) => [b.party_id, Number(b.balance_paise)])
    : []);

  const reps: Rep[] = rows.map((r) => ({ id: r.id, date: r.date, party_id: r.party.id, party: r.party.name, amount_paise: Number(r.amount_paise), lines: r.lines }));
  const a = analyse(reps, sold);
  const shopById = new Map(shops.map((s) => [s.id, s]));

  // Months on the chart: from the first replacement (or the period start) to the period end, at most 24.
  const lastM = to.slice(0, 7);
  const firstData = rows.length ? rows[rows.length - 1].date.slice(0, 7) : lastM;
  let firstM = from === '2000-01-01' ? firstData : from.slice(0, 7);
  if (firstM < shiftMonth(lastM, -23)) firstM = shiftMonth(lastM, -23);
  const months: string[] = [];
  for (let m = firstM; m <= lastM; m = shiftMonth(m, 1)) months.push(m);
  const monthVals = (k: 'qty' | 'amount') => months.map((m) => a.byMonth.get(m)?.[k] ?? 0);

  const keep = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams(Object.entries({ period, from: period === 'custom' ? from : undefined, to: period === 'custom' ? to : undefined, shop: shop ? String(shop) : undefined, ...p })
      .filter((e): e is [string, string] => !!e[1]));
    return `/replacements?${u}`;
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('Replacements')} sub={t('Faulty items customers brought back, and how often each party and product comes back')}>
        <Link href="/payments?replace=1" className="btn btn-primary"><Plus aria-hidden />{t('New replacement')}</Link>
      </PageHeader>

      <div className="overflow-x-auto"><Seg items={PERIODS.filter((p) => p !== 'custom').map((p) => ({ href: keep({ period: p, from: undefined, to: undefined }), label: t(PERIOD_LABEL[p]), active: p === period }))} /></div>
      <form className="flex flex-wrap items-end gap-2" action="/replacements">
        <input type="hidden" name="period" value="custom" />
        {shop && <input type="hidden" name="shop" value={shop} />}
        <label className="field"><span>{t('From')}</span><input type="date" name="from" defaultValue={from === '2000-01-01' ? '' : from} /></label>
        <label className="field"><span>{t('To')}</span><input type="date" name="to" defaultValue={to} /></label>
        <button className={`btn ${period === 'custom' ? 'btn-primary' : ''}`}>{t('Custom dates')}</button>
      </form>
      <ShopFilter shops={shops} current={shop} href={(s) => keep({ shop: s ? String(s) : undefined })} />
      <p className="text-sm text-muted-foreground">{from === '2000-01-01' ? t('All time') : `${formatDate(from)} – ${formatDate(to)}`}</p>

      <KpiStrip items={[
        { label: t('Replacements'), value: String(a.count), help: t('times customers brought items back') },
        { label: t('Pieces replaced'), value: pcs(a.qty), tone: 'loss' },
        { label: t('Money given'), value: formatINR(a.amount), help: t('credited to parties'), tone: 'gold' },
        { label: t('Replacement ratio'), value: pct(a.ratio), help: t('{q} of {s} pieces sold to these parties', { q: pcs(a.qty), s: pcs(a.soldQty) }) },
      ]} />

      {rows.length === 0 ? <Empty action={<Link href="/payments?replace=1" className="btn btn-primary"><Plus aria-hidden />{t('New replacement')}</Link>}>{t('No replacements in this period.')}</Empty> : <>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={t('Pieces replaced by month')}>
            <ColumnChart labels={months.map(monthShort)} series={[{ name: t('Pieces'), color: CHART_COLORS[2], values: monthVals('qty') }]} format={pcs} axis={(v) => pcs(v)} floor={4} />
          </Panel>
          <Panel title={t('Money given by month')}>
            <ColumnChart labels={months.map(monthShort)} series={[{ name: t('Money given'), color: CHART_COLORS[0], values: monthVals('amount') }]} />
          </Panel>
          <Panel title={t('Products replaced most')} sub={t('Pieces replaced; ratio = replaced ÷ sold to these parties')}>
            <RankBars items={a.byItem.slice(0, 10).map((i) => ({ label: i.name, value: i.qty, sub: `${pct(i.ratio)} · ${t('{n} times', { n: i.count })}${i.amount ? ` · ${formatINR(i.amount)}` : ''}` }))} format={(v) => pcs(v)} empty="" />
          </Panel>
          <Panel title={t('Parties who replace most')} sub={t('Pieces replaced; ratio = replaced ÷ sold to that party')}>
            <RankBars items={a.byParty.slice(0, 10).map((p) => ({ label: p.name, value: p.qty, href: `/parties/${p.party_id}`, sub: `${pct(p.ratio)} · ${t('{n} times', { n: p.count })}${p.amount ? ` · ${formatINR(p.amount)}` : ''}` }))} format={(v) => pcs(v)} empty="" />
          </Panel>
          <Panel title={t('Money given by party')}>
            <Donut centerLabel={t('Money given')} centerValue={formatINR(a.amount)} empty={t('No money given for replacements.')}
              items={a.byParty.slice(0, 6).map((p, i) => ({ label: p.name, value: p.amount, color: CHART_COLORS[i % CHART_COLORS.length], href: `/parties/${p.party_id}` }))} />
          </Panel>
          <Panel title={t('Pieces by product')}>
            <Donut centerLabel={t('Pieces replaced')} centerValue={pcs(a.qty)} format={pcs}
              items={a.byItem.slice(0, 6).map((i, n) => ({ label: i.name, value: i.qty, color: CHART_COLORS[n % CHART_COLORS.length] }))} />
          </Panel>
        </div>

        <Panel title={t('Replacement ratio: each party, each product')} sub={t('Highest ratio first. Sold = pieces on sale invoices to that party in this period.')}>
          <Legend items={[{ label: t('20% or more'), color: '#D9534F' }, { label: t('10–20%'), color: '#E0BD7E' }, { label: t('Below 10%'), color: '#7BC596' }]} />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-muted-foreground">
                <tr><th className="py-2 pr-3 font-medium">{t('Party')}</th><th className="py-2 pr-3 font-medium">{t('Product')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('Replaced')}</th><th className="py-2 pr-3 text-right font-medium">{t('Sold')}</th><th className="py-2 text-right font-medium">{t('Ratio')}</th></tr>
              </thead>
              <tbody>
                {a.pairs.map((p) => {
                  const tone = p.ratio === null || p.ratio >= 0.2 ? 'bg-pay-soft text-pay' : p.ratio >= 0.1 ? 'bg-warn-soft text-warn' : 'bg-receive-soft text-receive';
                  return (
                    <tr key={`${p.party_id}:${p.item_id}`} className="border-t">
                      <td className="py-2 pr-3"><Link href={`/parties/${p.party_id}`} className="font-semibold hover:underline">{p.party}</Link></td>
                      <td className="py-2 pr-3">{p.item}</td>
                      <td className="num py-2 pr-3 text-right">{pcs(p.qty)} {p.unit}</td>
                      <td className="num py-2 pr-3 text-right">{pcs(p.sold)}</td>
                      <td className="py-2 text-right"><span className={`chip num ${tone}`}>{p.ratio === null ? t('not sold') : pct(p.ratio)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <section className="space-y-2">
          <h2 className="section-title">{t('All replacements')}</h2>
          <div className="rows">
            {rows.map((r) => (
              <div key={r.id} className="row flex-wrap">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <Link href={`/parties/${r.party.id}`} className="min-w-0 truncate font-semibold hover:underline">{r.party.name}</Link>
                    <span className="num text-sm whitespace-nowrap"><Balance paise={balances.get(r.party.id) ?? 0} /></span>
                  </span>
                  {r.lines.map((l) => (
                    <span key={l.item_id} className="block text-sm">{l.name} × {pcs(l.qty)} {l.unit}{l.rate_paise ? <span className="num text-muted-foreground"> @ {formatINR(l.rate_paise)} = {formatINR(lineTotal(l))}</span> : null}</span>
                  ))}
                  <Meta><ShopTag shop={shopById.get(r.shop_id)} /><span className="whitespace-nowrap">{formatDate(r.date)}</span>{r.note && <span className="text-foreground">{r.note}</span>}</Meta>
                </span>
                <span className="num font-semibold whitespace-nowrap text-pay">{Number(r.amount_paise) ? formatINR(Number(r.amount_paise)) : t('No money')}</span>
                <span className="row-actions">
                  <Link href={`/payments?replace=1&edit=${r.id}`} className="icon-btn text-muted-foreground hover:text-foreground" title={t('Edit')} aria-label={t('Edit')}><Pencil aria-hidden /></Link>
                  <ActionButton action={deleteReplacement} id={r.id} label={t('Delete')} danger confirm={t('Delete this replacement? The money goes off the party\'s account.')} iconOnly icon={<Trash2 aria-hidden />} />
                </span>
              </div>
            ))}
          </div>
        </section>
      </>}
    </div>
  );
}
