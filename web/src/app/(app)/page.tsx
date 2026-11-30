import Link from 'next/link';
import { redirect } from 'next/navigation';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { getBusiness } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';

type Summary = {
  today_sales_paise: number; month_sales_paise: number; to_receive_paise: number; to_pay_paise: number;
  low_stock: { item_id: string; name: string; qty: number; unit: string }[];
};
type Recent = { id: string; doc_no: string; date: string; total_paise: number; status: string; party: { name: string } };

export default async function HomePage() {
  const business = await getBusiness();
  if (!business) redirect('/settings');
  const supabase = await createServerSupabase();
  const [summary, recent] = await Promise.all([
    supabase.rpc('dashboard_summary', { p_today: todayIST() }).then((r) => must(r) as Summary),
    supabase.from('invoice').select('id, doc_no, date, total_paise, status, party:party_id(name)')
      .order('created_at', { ascending: false }).limit(5).then((r) => must(r) as unknown as Recent[]),
  ]);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="page-title">{business.name}</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/invoices/new" className="btn btn-primary min-h-16 text-xl">+ New invoice</Link>
        <Link href="/purchases/new" className="btn min-h-16 text-xl">+ New purchase</Link>
        <Link href="/payments?new=1&direction=in" className="btn min-h-16 text-xl">+ Receive payment</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Sales today" value={summary.today_sales_paise} />
        <Tile label="Sales this month" value={summary.month_sales_paise} />
        <Tile label="To receive" value={summary.to_receive_paise} tone="text-green-700" href="/parties?kind=customer" />
        <Tile label="To pay" value={summary.to_pay_paise} tone="text-red-700" href="/parties?kind=supplier" />
      </div>

      {summary.low_stock.length > 0 && (
        <section className="card border-amber-300">
          <h2 className="mb-2 text-lg font-bold">Low stock</h2>
          <ul className="space-y-1">
            {summary.low_stock.map((i) => (
              <li key={i.item_id} className="flex justify-between">
                <Link href={`/items/${i.item_id}`} className="text-blue-800">{i.name}</Link>
                <span className={Number(i.qty) < 0 ? 'font-bold text-red-700' : ''}>{Number(i.qty)} {i.unit}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="mb-2 text-lg font-bold">Latest invoices</h2>
        {recent.length === 0 ? <p>No invoices yet.</p> : (
          <ul className="divide-y">
            {recent.map((r) => (
              <li key={r.id} className={`flex justify-between py-2 ${r.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>
                <Link href={`/invoices/${r.id}`} className="text-blue-800">{r.doc_no} · {r.party.name}</Link>
                <span>{formatINR(Number(r.total_paise))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, tone = '', href }: { label: string; value: number; tone?: string; href?: string }) {
  const body = (
    <>
      <div className="text-sm text-slate-600">{label}</div>
      <div className={`text-xl font-bold ${tone}`}>{formatINR(Number(value))}</div>
    </>
  );
  return href ? <Link href={href} className="card block">{body}</Link> : <div className="card">{body}</div>;
}
