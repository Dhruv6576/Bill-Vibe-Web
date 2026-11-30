import Link from 'next/link';
import { Balance } from '@/components/Balance';
import { must } from '@/lib/action';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';

type Search = Promise<{ q?: string; kind?: string }>;

export default async function PartiesPage({ searchParams }: { searchParams: Search }) {
  const { q = '', kind = '' } = await searchParams;
  const supabase = await createServerSupabase();
  let query = supabase.from('party').select('*').is('deleted_at', null).order('name');
  if (q) query = query.ilike('name', `%${q}%`);
  if (kind === 'customer' || kind === 'supplier') query = query.in('kind', [kind, 'both']);
  const [parties, balances] = await Promise.all([
    query.then((r) => must(r) as Party[]),
    supabase.from('party_balance').select('party_id, balance_paise').then((r) => must(r) as { party_id: string; balance_paise: number }[]),
  ]);
  const bal = new Map(balances.map((b) => [b.party_id, Number(b.balance_paise)]));
  const tab = (k: string, label: string) => (
    <Link href={`/parties?kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`btn ${kind === k ? 'btn-primary' : ''}`}>{label}</Link>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">Parties</h1>
        <Link href="/parties/new" className="btn btn-primary">+ New party</Link>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search parties" className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3" />
        {kind && <input type="hidden" name="kind" value={kind} />}
        <button className="btn">Search</button>
      </form>
      <div className="flex flex-wrap gap-2">{tab('', 'All')}{tab('customer', 'Customers')}{tab('supplier', 'Suppliers')}</div>
      {parties.length === 0 ? (
        <p className="card">No parties yet.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Party</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              {parties.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/parties/${p.id}`} className="font-semibold text-blue-800">{p.name}</Link>
                    <div className="text-sm text-slate-500">{p.phone ?? ''}{p.gstin ? ` · ${p.gstin}` : ''}</div>
                  </td>
                  <td className="text-right whitespace-nowrap"><Balance paise={bal.get(p.id) ?? 0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
