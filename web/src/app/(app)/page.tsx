import { ArrowDownLeft, ArrowUpRight, ChevronRight, PackagePlus, ReceiptText, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Empty, Meta, PageHeader } from '@/components/ui';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate } from '@/lib/month';
import { getBusiness } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';

type Summary = {
  today_sales_paise: number; month_sales_paise: number; to_receive_paise: number; to_pay_paise: number;
  low_stock: { item_id: string; name: string; qty: number; unit: string }[];
};
type Recent = { id: string; doc_no: string; date: string; total_paise: number; status: string; party: { name: string } };

const ACTIONS = [
  { href: '/invoices/new', label: 'New invoice', hint: 'Bill a customer', icon: ReceiptText, main: true },
  { href: '/purchases/new', label: 'Stock arrived', hint: 'Enter a purchase bill', icon: PackagePlus },
  { href: '/payments?new=1&direction=in', label: 'Money received', hint: 'From a customer', icon: ArrowDownLeft },
  { href: '/payments?new=1&direction=out', label: 'Money paid', hint: 'To a supplier', icon: ArrowUpRight },
];

export default async function HomePage() {
  const supabase = await createServerSupabase();
  const [business, summary, recent] = await Promise.all([
    getBusiness(),
    supabase.rpc('dashboard_summary', { p_today: todayIST() }).then((r) => must(r) as Summary),
    supabase.from('invoice').select('id, doc_no, date, total_paise, status, party:party_id(name)')
      .order('created_at', { ascending: false }).limit(6).then((r) => must(r) as unknown as Recent[]),
  ]);
  if (!business) redirect('/settings');

  return (
    <div className="space-y-6">
      <PageHeader title="Today" sub={new Date(`${todayIST()}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} />

      <section aria-label="Money position" className="relative overflow-hidden rounded-2xl bg-board p-5 text-white sm:p-7">
        <Traces />
        <div className="relative grid gap-5 sm:grid-cols-2">
          <Link href="/parties?kind=customer" className="group block">
            <div className="text-board-ink">To receive from customers</div>
            <div className="num mt-1 text-[2.1rem] leading-none font-semibold sm:text-[2.6rem]">{formatINR(Number(summary.to_receive_paise))}</div>
          </Link>
          <Link href="/parties?kind=supplier" className="group block">
            <div className="text-board-ink">To pay suppliers</div>
            <div className="num mt-1 text-[2.1rem] leading-none font-semibold text-[#f3c6a1] sm:text-[2.6rem]">{formatINR(Number(summary.to_pay_paise))}</div>
          </Link>
        </div>
        <div className="relative mt-6 flex flex-wrap gap-x-8 gap-y-2 border-t border-white/15 pt-4">
          <div><span className="text-board-ink">Sales today </span><span className="num font-semibold">{formatINR(Number(summary.today_sales_paise))}</span></div>
          <div><span className="text-board-ink">This month </span><span className="num font-semibold">{formatINR(Number(summary.month_sales_paise))}</span></div>
        </div>
      </section>

      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ACTIONS.map(({ href, label, hint, icon: Icon, main }) => (
          <Link key={href} href={href}
            className={`flex min-h-28 flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${main ? 'border-copper bg-copper text-white hover:bg-copper-2' : 'border-line bg-white hover:border-board/40'}`}>
            <Icon className={`size-7 ${main ? '' : 'text-board'}`} aria-hidden />
            <span>
              <span className="block text-lg leading-tight font-semibold">{label}</span>
              <span className={`text-sm ${main ? 'text-white/85' : 'text-muted'}`}>{hint}</span>
            </span>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="space-y-3 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Latest invoices</h2>
            <Link href="/invoices" className="font-medium text-board hover:underline">All invoices</Link>
          </div>
          {recent.length === 0 ? (
            <Empty action={<Link href="/invoices/new" className="btn btn-copper">Make the first invoice</Link>}>No invoices yet.</Empty>
          ) : (
            <div className="rows">
              {recent.map((r) => {
                const cancelled = r.status === 'cancelled';
                return (
                  <Link key={r.id} href={`/invoices/${r.id}`} className="row">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-semibold ${cancelled ? 'text-muted line-through' : ''}`}>{r.party.name}</span>
                      <Meta><span>{r.doc_no}</span><span>{formatDate(r.date)}</span>{cancelled && <span className="font-semibold text-pay">Cancelled</span>}</Meta>
                    </span>
                    <span className={`num font-semibold ${cancelled ? 'text-muted line-through' : ''}`}>{formatINR(Number(r.total_paise))}</span>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3 lg:col-span-2">
          <h2 className="section-title">Running low</h2>
          {summary.low_stock.length === 0 ? (
            <Empty>Stock is fine. Items show here when they reach their warning level.</Empty>
          ) : (
            <div className="rows">
              {summary.low_stock.map((i) => {
                const neg = Number(i.qty) < 0;
                return (
                  <Link key={i.item_id} href={`/items/${i.item_id}`} className="row">
                    <TriangleAlert className={`size-5 shrink-0 ${neg ? 'text-pay' : 'text-warn'}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{i.name}</span>
                    <span className={`num font-semibold ${neg ? 'text-pay' : 'text-warn'}`}>{Number(i.qty)} {i.unit}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Copper traces and vias in the corner of the board panel. Decorative. */
function Traces() {
  return (
    <svg aria-hidden className="pointer-events-none absolute -top-2 right-0 h-full w-[min(55%,420px)] opacity-35" viewBox="0 0 400 220" fill="none" preserveAspectRatio="xMaxYMin meet">
      <g stroke="#c9844d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M400 30H300l-30 30H180" /><path d="M400 70H320l-20 20v60l-25 25H210" />
        <path d="M400 115h-50l-15 15v90" /><path d="M260 0v20l20 20h120" /><path d="M400 175h-30l-20 20v25" />
      </g>
      <g fill="#0f3b2c" stroke="#c9844d" strokeWidth="2.5">
        <circle cx="180" cy="60" r="6" /><circle cx="210" cy="175" r="6" /><circle cx="335" cy="220" r="6" /><circle cx="260" cy="0" r="6" />
      </g>
    </svg>
  );
}
