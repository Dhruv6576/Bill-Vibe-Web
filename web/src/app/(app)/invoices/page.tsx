import { search } from '@/lib/search';
import { ArrowDownLeft, ArrowUpDown, Download, Eye, FileText, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, MonthNav, PageHeader, SearchBox } from '@/components/kit';
import { must } from '@/lib/action';
import { allocateAll, type InvoiceStatus } from '@/lib/allocation';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { getShops } from '@/lib/queries';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';

type Search = Promise<{ month?: string; q?: string; status?: string; sort?: string; dir?: string; shop?: string }>;
type Row = { id: string; shop_id: number; created_at: string; updated_at: string; doc_no: string; date: string; total_paise: number; status: string; party_id: string; party: { name: string; gstin: string | null; phone: string | null } };
type Tab = 'all' | 'unpaid' | 'partial' | 'paid' | 'cancelled';

const PILL: Record<string, string> = {
  paid: 'bg-receive-soft text-receive', partial: 'bg-warn-soft text-warn', unpaid: 'bg-pay-soft text-pay', cancelled: 'bg-hover-2 text-muted-foreground',
};
// English keys; shown through t().
const LABEL: Record<string, string> = { paid: k('Paid'), partial: k('Partial'), unpaid: k('Unpaid'), cancelled: k('Cancelled') };

export default async function InvoicesPage({ searchParams }: { searchParams: Search }) {
  const p = await searchParams;
  const t = await getT();
  const q = p.q ?? '';
  const all = p.month === 'all';
  const month = safeMonth(p.month, todayIST().slice(0, 7));
  const tab = (['unpaid', 'partial', 'paid', 'cancelled'].includes(p.status ?? '') ? p.status : 'all') as Tab;
  const sort = ['date', 'party', 'amount', 'due'].includes(p.sort ?? '') ? p.sort! : 'date';
  const dir = p.dir === 'asc' ? 1 : -1;
  const shop = safeShop(p.shop);
  const shops = await getShops();
  const shopById = new Map(shops.map((s) => [s.id, s]));

  const supabase = await createServerSupabase();
  let query = supabase.from('invoice').select('id, shop_id, created_at, updated_at, doc_no, date, total_paise, status, party_id, party:party_id!inner(name, gstin, phone)');
  if (shop) query = query.eq('shop_id', shop);
  if (!all) { const { from, to } = monthRange(month); query = query.gte('date', from).lt('date', to); }
  const rows = must(await query.order('date', { ascending: false }).order('seq', { ascending: false })) as unknown as Row[];

  // Paid / partial / unpaid from each party's ledger (payments settle the oldest invoices first).
  const partyIds = [...new Set(rows.map((r) => r.party_id))];
  const ledger = partyIds.length
    ? must(await supabase.from('party_ledger').select('party_id, shop_id, kind, source_id, date, created_at, debit_paise, credit_paise').in('party_id', partyIds)) as Parameters<typeof allocateAll>[0]
    : [];
  const alloc = allocateAll(ledger);
  const statusOf = (r: Row): string => (r.status === 'cancelled' ? 'cancelled' : alloc.get(r.id)?.status ?? 'unpaid');
  const dueOf = (r: Row): number => (r.status === 'cancelled' ? 0 : (alloc.get(r.id) as InvoiceStatus | undefined)?.due ?? Number(r.total_paise));

  // Typing just the number (9) finds SHE/2026-27/0009 first.
  const searched = search(rows, q, (r) => [r.doc_no.split('/').pop()?.replace(/^0+/, ''), r.doc_no, r.party.name, r.party.phone, r.party.gstin]);
  const count = (tb: Tab) => (tb === 'all' ? searched.filter((r) => r.status !== 'cancelled').length : searched.filter((r) => statusOf(r) === tb).length);
  const shown = searched.filter((r) => (tab === 'all' ? true : statusOf(r) === tab))
    .sort((a, b) => dir * (sort === 'party' ? a.party.name.localeCompare(b.party.name)
      : sort === 'amount' ? Number(a.total_paise) - Number(b.total_paise)
        : sort === 'due' ? dueOf(a) - dueOf(b) : a.date.localeCompare(b.date)));
  const activeRows = searched.filter((r) => r.status !== 'cancelled');
  const totalBilled = activeRows.reduce((s, r) => s + Number(r.total_paise), 0);
  const totalDue = activeRows.reduce((s, r) => s + dueOf(r), 0);

  const href = (patch: Record<string, string | undefined>) => {
    const next = { month: all ? 'all' : month, q: q || undefined, status: tab === 'all' ? undefined : tab, sort, dir: dir === 1 ? 'asc' : undefined, shop: shop ? String(shop) : undefined, ...patch };
    const sp = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    return `/invoices?${sp}`;
  };
  const sortHead = (k: string, label: string, right = false) => (
    <th className={right ? 'text-right' : ''}>
      <Link href={href({ sort: k, dir: sort === k && dir === -1 ? 'asc' : undefined })} className={`inline-flex items-center gap-1 hover:text-foreground ${sort === k ? 'text-foreground' : ''}`}>
        {label}<ArrowUpDown className="size-3 opacity-60" />
      </Link>
    </th>
  );

  return (
    <div className="space-y-4">
      <PageHeader title={t('Invoices')} sub={shops.length > 1 ? t('Bills from both shops. The coloured tag shows which shop') : undefined}>
        <a href={`/api/export/sales?month=${month}`} className="btn"><Download />{t('Export')}</a>
        <Link href="/invoices/new" className="btn btn-gold font-semibold"><Plus />{t('New invoice')}</Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Mini label={t('Invoices')} value={String(activeRows.length)} />
        <Mini label={t('Billed')} value={formatINR(totalBilled)} />
        <Mini label={t('Received')} value={formatINR(totalBilled - totalDue)} tone="text-receive" />
        <Mini label={t('Due')} value={formatINR(totalDue)} tone="text-pay" />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b pb-3">
        <ShopFilter shops={shops} current={shop} href={(s) => href({ shop: s })} />
        <div className="flex flex-wrap items-center gap-1">
        {(['all', 'unpaid', 'partial', 'paid', 'cancelled'] as Tab[]).map((tb) => (
          <Link key={tb} href={href({ status: tb === 'all' ? undefined : tb })} prefetch
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${tab === tb ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-hover-2 hover:text-foreground'}`}>
            {tb === 'all' ? t('All') : t(LABEL[tb])} <span className="opacity-70">({count(tb)})</span>
          </Link>
        ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {all ? <Link href={href({ month: todayIST().slice(0, 7) })} prefetch className="btn">{t('This month only')}</Link> : <MonthNav month={month} path="/invoices" keep={{ q, status: tab === 'all' ? undefined : tab, shop: shop ? String(shop) : undefined }} />}
        {!all && <Link href={href({ month: 'all' })} prefetch className="btn">{t('All time')}</Link>}
        <SearchBox q={q} placeholder={t('Search invoice no., party, phone, GSTIN')} keep={{ month: all ? 'all' : month, status: tab === 'all' ? undefined : tab, shop: shop ? String(shop) : undefined }} />
      </div>

      {shown.length === 0 ? (
        <Empty action={!q && tab === 'all' ? <Link href="/invoices/new" className="btn btn-gold font-semibold"><Plus />{t('New invoice')}</Link> : undefined}>
          {q ? t('No invoice matches “{q}”.', { q }) : tab === 'all' ? t('No invoices in this period.') : t('No {status} invoices in this period.', { status: t(LABEL[tab]).toLowerCase() })}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="table min-w-[760px]">
            <thead>
              <tr>
                {sortHead('date', t('Invoice'))}
                {sortHead('party', t('Party'))}
                {sortHead('amount', t('Amount'), true)}
                {sortHead('due', t('Due'), true)}
                <th>{t('Status')}</th>
                <th className="text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const st = statusOf(r);
                const due = dueOf(r);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/invoices/${r.id}`} className="font-mono text-[0.82rem] font-semibold hover:text-gold">{r.doc_no}</Link>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShopTag shop={shopById.get(r.shop_id)} className="!px-1.5 !py-0 text-[0.68rem]" />{formatDate(r.date)}, {formatTime(r.created_at)}</div>
                    </td>
                    <td className="max-w-[260px]">
                      <Link href={`/parties/${r.party_id}`} className="block truncate font-medium hover:text-gold">{r.party.name}</Link>
                      <div className="truncate text-xs text-muted-foreground">{shopById.get(r.shop_id)?.gst_registered === false ? (r.party.phone ?? '') : (r.party.gstin ?? r.party.phone ?? t('No GSTIN'))}</div>
                    </td>
                    <td className={`num text-right font-semibold ${st === 'cancelled' ? 'text-muted-foreground line-through' : ''}`}>{formatINR(Number(r.total_paise))}</td>
                    <td className={`num text-right text-sm ${due > 0 ? 'font-semibold text-pay' : 'text-muted-foreground'}`}>{st === 'cancelled' ? '—' : formatINR(due)}</td>
                    <td><span className={`chip ${PILL[st]}`}><span className="mr-1.5 size-1.5 rounded-full bg-current" />{t(LABEL[st])}</span></td>
                    <td>
                      <div className="flex justify-end gap-1">
                        {due > 0 && (
                          <Link href={`/payments?new=1&party=${r.party_id}&direction=in&invoice=${r.id}&shop=${r.shop_id}`} title={t('Receive payment')} aria-label={`Receive payment for ${r.doc_no}`}
                            className="grid size-8 place-items-center rounded-full text-receive hover:bg-receive-soft"><ArrowDownLeft className="size-4" /></Link>
                        )}
                        <a href={`/api/pdf/invoice/${r.id}?v=${encodeURIComponent(r.updated_at)}`} target="_blank" rel="noopener" title={t('Open PDF')} aria-label={`Open PDF of ${r.doc_no}`}
                          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-hover-2 hover:text-foreground"><FileText className="size-4" /></a>
                        <Link href={`/invoices/${r.id}`} title={t('View')} aria-label={`View ${r.doc_no}`}
                          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-hover-2 hover:text-foreground"><Eye className="size-4" /></Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Mini({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border bg-card px-4 py-3">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={`num mt-1 text-lg font-semibold tracking-tight ${tone}`}>{value}</div>
    </div>
  );
}
