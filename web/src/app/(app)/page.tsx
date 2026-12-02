import { ArrowDownLeft, ArrowUpRight, PackagePlus, Plus, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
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

export default async function HomePage() {
  const supabase = await createServerSupabase();
  const [business, summary, recent] = await Promise.all([
    getBusiness(),
    supabase.rpc('dashboard_summary', { p_today: todayIST() }).then((r) => must(r) as Summary),
    supabase.from('invoice').select('id, doc_no, date, total_paise, status, party:party_id(name)')
      .order('created_at', { ascending: false }).limit(6).then((r) => must(r) as unknown as Recent[]),
  ]);
  if (!business) redirect('/settings');
  const today = new Date(`${todayIST()}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const stats = [
    { label: 'To receive', value: summary.to_receive_paise, note: 'Customers owe you', href: '/parties?kind=customer', tone: 'text-receive' },
    { label: 'To pay', value: summary.to_pay_paise, note: 'You owe suppliers', href: '/parties?kind=supplier', tone: 'text-pay' },
    { label: 'Sales today', value: summary.today_sales_paise, note: 'Invoices dated today', href: '/invoices', tone: '' },
    { label: 'Sales this month', value: summary.month_sales_paise, note: 'Including GST', href: '/invoices', tone: '' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" sub={today}>
        <Button asChild size="lg"><Link href="/invoices/new"><Plus />New invoice</Link></Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-xl transition-shadow hover:shadow-md">
            <Card className="h-full bg-gradient-to-t from-primary/5 to-card shadow-xs">
              <CardHeader>
                <CardDescription>{s.label}</CardDescription>
                <CardTitle className={`num text-2xl font-semibold tabular-nums lg:text-[1.7rem] ${s.tone}`}>{formatINR(Number(s.value))}</CardTitle>
              </CardHeader>
              <CardFooter className="text-sm text-muted-foreground">{s.note}</CardFooter>
            </Card>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href="/purchases/new"><PackagePlus />Stock arrived</Link></Button>
        <Button asChild variant="outline"><Link href="/payments?new=1&direction=in"><ArrowDownLeft className="text-receive" />Money received</Link></Button>
        <Button asChild variant="outline"><Link href="/payments?new=1&direction=out"><ArrowUpRight className="text-pay" />Money paid</Link></Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent invoices</CardTitle>
            <CardDescription>The last {recent.length || ''} invoices you made</CardDescription>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href="/invoices">View all</Link></Button></CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {recent.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-muted-foreground">
                <p>No invoices yet.</p>
                <Button asChild><Link href="/invoices/new"><Plus />Make the first invoice</Link></Button>
              </div>
            ) : (
              <table className="table">
                <thead><tr><th className="pl-6">Party</th><th className="hidden sm:table-cell">Invoice</th><th className="hidden sm:table-cell">Date</th><th className="pr-6 text-right">Amount</th></tr></thead>
                <tbody>
                  {recent.map((r) => {
                    const cancelled = r.status === 'cancelled';
                    return (
                      <tr key={r.id} className="relative">
                        <td className="pl-6 font-medium">
                          <Link href={`/invoices/${r.id}`} className="after:absolute after:inset-0">{r.party.name}</Link>
                          <div className="text-xs text-muted-foreground sm:hidden">{r.doc_no}</div>
                        </td>
                        <td className="hidden text-muted-foreground sm:table-cell">{r.doc_no}</td>
                        <td className="hidden text-muted-foreground sm:table-cell">{formatDate(r.date)}</td>
                        <td className="num pr-6 text-right font-medium">
                          {cancelled ? <Badge variant="outline" className="text-pay">Cancelled</Badge> : formatINR(Number(r.total_paise))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low stock</CardTitle>
            <CardDescription>Items at or below their warning level</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.low_stock.length === 0 ? (
              <p className="text-sm text-muted-foreground">All items are above their warning level.</p>
            ) : (
              <ul className="space-y-1">
                {summary.low_stock.map((i) => {
                  const neg = Number(i.qty) < 0;
                  return (
                    <li key={i.item_id}>
                      <Link href={`/items/${i.item_id}`} className="-mx-2 flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted">
                        <TriangleAlert className={`size-4 shrink-0 ${neg ? 'text-pay' : 'text-warn'}`} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{i.name}</span>
                        <span className={`num font-medium ${neg ? 'text-pay' : 'text-warn'}`}>{Number(i.qty)} {i.unit}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
