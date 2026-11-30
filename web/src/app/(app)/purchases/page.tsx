import Link from 'next/link';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';

type Row = { id: string; supplier_bill_no: string | null; date: string; total_paise: number; party: { name: string } };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string }> }) {
  const params = await searchParams;
  const q = (params.q ?? '').toLowerCase();
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const rows = must(await supabase.from('purchase').select('id, supplier_bill_no, date, total_paise, party:party_id!inner(name)')
    .is('deleted_at', null).gte('date', from).lt('date', to).order('date', { ascending: false })) as unknown as Row[];
  const filtered = q ? rows.filter((r) => r.party.name.toLowerCase().includes(q) || (r.supplier_bill_no ?? '').toLowerCase().includes(q)) : rows;
  const total = filtered.reduce((s, r) => s + Number(r.total_paise), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">Purchases</h1>
        <Link href="/purchases/new" className="btn btn-primary">+ New purchase</Link>
      </div>
      <form className="flex flex-wrap gap-2">
        <input type="month" name="month" defaultValue={month} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <input name="q" defaultValue={params.q ?? ''} placeholder="Supplier or bill no." className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3" />
        <button className="btn">Show</button>
      </form>
      <p className="text-lg">Month total: <strong>{formatINR(total)}</strong></p>
      {filtered.length === 0 ? <p className="card">No purchases in this month.</p> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Supplier</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/purchases/${r.id}`} className="font-semibold text-blue-800">{r.date}</Link>
                    {r.supplier_bill_no && <div className="text-sm">Bill {r.supplier_bill_no}</div>}
                  </td>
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
