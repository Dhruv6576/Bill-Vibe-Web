import { Download, FileSpreadsheet } from 'lucide-react';
import { MonthNav, PageHeader, Stat } from '@/components/kit';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { monthLabel, safeMonth } from '@/lib/month';
import { loadReportData } from '@/reports/data';
import { gstr3b } from '@/reports/gstr';
import { gstOnly } from '@/reports/sheets';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';

const DOWNLOADS = [
  ['all', k('CA pack (everything, one file)')],
  ['sales', k('Sales register')],
  ['purchases', k('Purchase register')],
  ['gstr1', k('GSTR-1 (B2B, B2CL, B2CS, HSN)')],
  ['gstr3b', k('GSTR-3B summary')],
  ['stock', k('Stock summary (today)')],
  ['expenses', k('Expenses')],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const t = await getT();
  const month = safeMonth((await searchParams).month, todayIST().slice(0, 7));
  const data = await loadReportData(month);
  const gd = gstOnly(data);
  const g = gstr3b(gd.invoices, gd.purchases);
  const sales = data.invoices.filter((i) => i.status === 'active').reduce((s, i) => s + Number(i.total_paise), 0);
  const salesBy = (data.shops ?? []).map((s) => ({ ...s, total: data.invoices.filter((i) => i.status === 'active' && (i.shop_id ?? 1) === s.id).reduce((t, i) => t + Number(i.total_paise), 0) }));
  const gstNames = (data.shops ?? []).filter((s) => s.gst_registered).map((s) => s.name).join(', ');
  const purchases = data.purchases.filter((p) => !p.deleted).reduce((s, p) => s + Number(p.total_paise), 0);
  const expenses = data.expenses.reduce((s, e) => s + Number(e.amount_paise), 0);
  const tax = (t: typeof g.net) => t.cgst + t.sgst + t.igst;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Reports')} sub={t('Monthly summary and Excel files for your CA')} />
      <MonthNav month={month} path="/reports" />

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label={t('Sales, both shops')}>
          {formatINR(sales)}
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{salesBy.map((s) => `${s.name} ${formatINR(s.total)}`).join(', ')}</span>
        </Stat>
        <Stat label={t('Purchases (with GST)')}>{formatINR(purchases)}</Stat>
        <Stat label={t('Expenses')}>{formatINR(expenses)}</Stat>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('GST for')} {monthLabel(month)}</h2>
        <p className="text-sm text-muted-foreground">{t('Only')} {gstNames || 'the GST shop'}. The shop without GSTIN is left out of GST returns.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label={t('GST on sales')}>{formatINR(tax(g.outward))}</Stat>
          <Stat label={t('GST credit (ITC)')}>{formatINR(tax(g.itc))}</Stat>
          <Stat label={tax(g.net) >= 0 ? t('GST to pay') : t('GST credit left')} tone={tax(g.net) >= 0 ? 'text-pay' : 'text-receive'}>{formatINR(Math.abs(tax(g.net)))}</Stat>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Download Excel for CA')}</h2>
        <a href={`/api/export/all?month=${month}`} className="flex items-center gap-4 rounded-xl bg-primary p-4 text-white hover:bg-primary/90">
          <FileSpreadsheet className="size-8 shrink-0" aria-hidden />
          <span className="flex-1"><span className="block text-lg font-semibold">{t('CA pack')}</span><span className="text-primary-foreground/80">{t('Everything for')} {monthLabel(month)} in one file</span></span>
          <Download className="size-6" aria-hidden />
        </a>
        <div className="rows">
          {DOWNLOADS.filter(([k]) => k !== 'all').map(([key, label]) => (
            <a key={key} href={`/api/export/${key}?month=${month}`} className="row">
              <FileSpreadsheet className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex-1 font-medium">{t(label)}</span>
              <Download className="size-5 text-muted-foreground" aria-hidden />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
