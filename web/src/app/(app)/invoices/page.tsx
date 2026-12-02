import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, MonthNav, PageHeader, SearchBox } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';

type Search = Promise<{ month?: string; q?: string }>;
type Row = { id: string; doc_no: string; date: string; total_paise: number; status: string; party: { name: string } };

export default async function InvoicesPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const q = params.q ?? '';
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const query = supabase.from('invoice').select('id, doc_no, date, total_paise, status, party:party_id!inner(name)')
    .gte('date', from).lt('date', to).order('date', { ascending: false }).order('seq', { ascending: false });
  const rows = must(await query) as unknown as Row[];
  const needle = q.toLowerCase();
  const filtered = q ? rows.filter((r) => r.doc_no.toLowerCase().includes(needle) || r.party.name.toLowerCase().includes(needle)) : rows;
  const active = filtered.filter((r) => r.status === 'active');
  const total = active.reduce((s, r) => s + Number(r.total_paise), 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Invoices">
        <Link href="/invoices/new" className="btn btn-primary"><Plus aria-hidden />New invoice</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <MonthNav month={month} path="/invoices" keep={{ q }} />
        <SearchBox q={q} placeholder="Search number or party" keep={{ month }} />
      </div>

      <div className="card flex items-baseline justify-between py-3 sm:py-4">
        <span className="text-muted-foreground">{active.length} {active.length === 1 ? 'invoice' : 'invoices'}</span>
        <span><span className="text-muted-foreground">Total </span><strong className="num text-lg">{formatINR(total)}</strong></span>
      </div>

      {filtered.length === 0 ? (
        <Empty action={!q && <Link href="/invoices/new" className="btn btn-primary"><Plus aria-hidden />New invoice</Link>}>
          {q ? `No invoice matches “${q}” in this month.` : 'No invoices in this month.'}
        </Empty>
      ) : (
        <div className="rows">
          {filtered.map((r) => {
            const cancelled = r.status === 'cancelled';
            return (
              <Link key={r.id} href={`/invoices/${r.id}`} className="row">
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${cancelled ? 'text-muted-foreground line-through' : ''}`}>{r.party.name}</span>
                  <Meta><span>{r.doc_no}</span><span>{formatDate(r.date)}</span>{cancelled && <span className="font-semibold text-pay">Cancelled</span>}</Meta>
                </span>
                <span className={`num font-semibold whitespace-nowrap ${cancelled ? 'text-muted-foreground line-through' : ''}`}>{formatINR(Number(r.total_paise))}</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
