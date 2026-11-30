import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { safeMonth } from '@/lib/month';
import { loadReportData } from '@/reports/data';
import { gstr3b } from '@/reports/gstr';

const DOWNLOADS = [
  ['all', 'CA pack (everything, one file)'],
  ['sales', 'Sales register'],
  ['purchases', 'Purchase register'],
  ['gstr1', 'GSTR-1 (B2B, B2CL, B2CS, HSN)'],
  ['gstr3b', 'GSTR-3B summary'],
  ['stock', 'Stock summary (today)'],
  ['expenses', 'Expenses'],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const month = safeMonth((await searchParams).month, todayIST().slice(0, 7));
  const data = await loadReportData(month);
  const g = gstr3b(data.invoices, data.purchases);
  const sales = data.invoices.filter((i) => i.status === 'active').reduce((s, i) => s + Number(i.total_paise), 0);
  const purchases = data.purchases.filter((p) => !p.deleted).reduce((s, p) => s + Number(p.total_paise), 0);
  const expenses = data.expenses.reduce((s, e) => s + Number(e.amount_paise), 0);
  const tax = (t: typeof g.net) => t.cgst + t.sgst + t.igst;

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="page-title">Reports</h1>
      <form className="flex gap-2">
        <input type="month" name="month" defaultValue={month} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <button className="btn">Show</button>
      </form>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="Sales (incl. GST)" v={sales} />
        <Tile label="Purchases (incl. GST)" v={purchases} />
        <Tile label="Expenses" v={expenses} />
        <Tile label="GST on sales" v={tax(g.outward)} />
        <Tile label="GST credit (ITC)" v={tax(g.itc)} />
        <Tile label={tax(g.net) >= 0 ? 'GST to pay' : 'GST credit left'} v={Math.abs(tax(g.net))} />
      </div>
      <section className="card space-y-2">
        <h2 className="text-lg font-bold">Download Excel for CA</h2>
        {DOWNLOADS.map(([key, label]) => (
          <a key={key} href={`/api/export/${key}?month=${month}`} className={`btn w-full justify-start ${key === 'all' ? 'btn-primary' : ''}`}>{label}</a>
        ))}
      </section>
    </div>
  );
}

function Tile({ label, v }: { label: string; v: number }) {
  return <div className="card"><div className="text-sm text-slate-600">{label}</div><div className="text-lg font-bold">{formatINR(v)}</div></div>;
}
