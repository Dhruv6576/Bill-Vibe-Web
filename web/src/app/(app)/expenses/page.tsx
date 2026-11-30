import { ActionButton } from '@/components/ActionButton';
import { ExpenseForm } from '@/components/MoneyForms';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { deleteExpense } from '../payments/actions';

type Row = { id: string; date: string; category: string; amount_paise: number; mode: string; note: string | null };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const supabase = await createServerSupabase();
  const [rows, all] = await Promise.all([
    supabase.from('expense').select('id, date, category, amount_paise, mode, note').is('deleted_at', null)
      .gte('date', from).lt('date', to).order('date', { ascending: false }).then((r) => must(r) as Row[]),
    supabase.from('expense').select('category').is('deleted_at', null).then((r) => must(r) as { category: string }[]),
  ]);
  const categories = [...new Set(all.map((c) => c.category))].sort();
  const total = rows.reduce((s, r) => s + Number(r.amount_paise), 0);

  return (
    <div className="space-y-4">
      <h1 className="page-title">Expenses</h1>
      <ExpenseForm categories={categories} />
      <form className="flex gap-2">
        <input type="month" name="month" defaultValue={month} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <button className="btn">Show</button>
      </form>
      <p className="text-lg">Month total: <strong>{formatINR(total)}</strong></p>
      {rows.length === 0 ? <p className="card">No expenses in this month.</p> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Category</th><th className="text-right">Amount</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{r.date}</td>
                  <td>{r.category}{r.note ? <div className="text-sm text-slate-500">{r.note}</div> : null}</td>
                  <td className="text-right whitespace-nowrap">{formatINR(Number(r.amount_paise))}</td>
                  <td><ActionButton action={deleteExpense} id={r.id} label="Delete" danger confirm="Delete this expense?" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
