import Link from 'next/link';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { monthRange, safeMonth } from '@/lib/month';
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
  const filtered = q ? rows.filter((r) => r.doc_no.toLowerCase().includes(q.toLowerCase()) || r.party.name.toLowerCase().includes(q.toLowerCase())) : rows;
  const total = filtered.filter((r) => r.status === 'active').reduce((s, r) => s + Number(r.total_paise), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">Invoices</h1>
        <Link href="/invoices/new" className="btn btn-primary">+ New invoice</Link>
      </div>
      <form className="flex flex-wrap gap-2">
        <input type="month" name="month" defaultValue={month} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <input name="q" defaultValue={q} placeholder="Number or party" className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3" />
        <button className="btn">Show</button>
      </form>
      <p className="text-lg">Month total: <strong>{formatINR(total)}</strong></p>
      {filtered.length === 0 ? <p className="card">No invoices in this month.</p> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Invoice</th><th>Party</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={r.status === 'cancelled' ? 'text-slate-400 line-through' : ''}>
                  <td><Link href={`/invoices/${r.id}`} className="font-semibold text-blue-800">{r.doc_no}</Link><div className="text-sm">{r.date}</div></td>
                  <td>{r.party.name}</td>
                  <td className="text-right whitespace-nowrap">{formatINR(Number(r.total_paise))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
