import { ChevronDown, HardHat, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { OutboxList } from '@/components/Offline';
import { ActionButton } from '@/components/ActionButton';
import { type ExpenseEdit, ExpenseForm } from '@/components/MoneyForms';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/kit';
import { maybe, must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime, monthRange, safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { getShops, proofCounts } from '@/lib/queries';
import { deleteExpense } from '../payments/actions';
import { getT } from '@/lib/i18n/server';
import { ProofButton } from '@/components/ProofButton';

type Row = {
  id: string; shop_id: number; created_at: string; date: string; category: string; amount_paise: number; mode: string; note: string | null;
  /** Set for advances and salary paid to a worker: those are kept on the worker's page and only shown here. */
  worker_id?: string;
};
type WorkerPay = { id: string; worker_id: string; shop_id: number; created_at: string; date: string; kind: 'advance' | 'salary'; amount_paise: number; mode: string; note: string | null; worker: { name: string } };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; shop?: string; edit?: string }> }) {
  const t = await getT();
  const params = await searchParams;
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const shop = safeShop(params.shop);
  const supabase = await createServerSupabase();
  let query = supabase.from('expense').select('id, shop_id, created_at, date, category, amount_paise, mode, note').is('deleted_at', null).gte('date', from).lt('date', to);
  if (shop) query = query.eq('shop_id', shop);
  const workerQ = supabase.from('worker_payment').select('id, worker_id, shop_id, created_at, date, kind, amount_paise, mode, note, worker:worker_id!inner(name)')
    .is('deleted_at', null).gte('date', from).lt('date', to);
  const [expenses, allWorkerPays, all, shops] = await Promise.all([
    query.order('date', { ascending: false }).then((r) => must(r) as Row[]),
    // Worker salary and advances, by the date the money went out and the shop that paid.
    (shop ? workerQ.eq('shop_id', shop) : workerQ).then((r) => must(r) as unknown as WorkerPay[]),
    supabase.from('expense').select('category').is('deleted_at', null).then((r) => must(r) as { category: string }[]),
    getShops(),
  ]);
  const editing = params.edit && /^[0-9a-f-]{36}$/i.test(params.edit)
    ? maybe(await supabase.from('expense').select('id, shop_id, date, category, amount_paise, mode, note').eq('id', params.edit).is('deleted_at', null).maybeSingle()) as ExpenseEdit | null
    : null;
  const shopById = new Map(shops.map((s) => [s.id, s]));
  // Only shop 1 open (app key): worker payments are readable for both shops, so keep the visible shops' ones.
  const workerPays = allWorkerPays.filter((p) => shopById.has(p.shop_id));
  const rows: Row[] = [...expenses, ...workerPays.map((p) => ({
    id: p.id, shop_id: p.shop_id, created_at: p.created_at, date: p.date, mode: p.mode, amount_paise: p.amount_paise, worker_id: p.worker_id,
    category: p.kind === 'salary' ? t('Worker salary') : t('Worker advance (upaad)'), note: [p.worker.name, p.note].filter(Boolean).join(', '),
  }))].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const [expProofs, workerProofs] = await Promise.all([proofCounts('expense', expenses.map((e) => e.id)), proofCounts('worker_payment', workerPays.map((w) => w.id))]);
  const categories = [...new Set(all.map((c) => c.category))].sort();
  const total = rows.reduce((s, r) => s + Number(r.amount_paise), 0);
  const byCategory = [...rows.reduce((m, r) => m.set(r.category, (m.get(r.category) ?? 0) + Number(r.amount_paise)), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Expenses')} sub={t('Rent, electricity, wages and other running costs')} />

      {editing && (
        <section className="space-y-3">
          <h2 className="section-title">{t('Edit expense')}</h2>
          <ExpenseForm key={editing.id} categories={categories} shops={shops} expense={editing} />
        </section>
      )}

      {/* Folded until tapped, so the list is on screen too (phones especially). */}
      <details className={`group space-y-3 ${editing ? 'hidden' : ''}`}>
        <summary className="btn btn-primary w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden">
          <Plus aria-hidden />{t('Add an expense')}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3"><ExpenseForm categories={categories} shops={shops} /></div>
      </details>

      <div className="toolbar">
        <ShopFilter shops={shops} current={shop} href={(s) => `/expenses?month=${month}${s ? `&shop=${s}` : ''}`} />
        <MonthNav month={month} path="/expenses" keep={{ shop: shop ? String(shop) : undefined }} />
      </div>

      <div className="card space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground">{t('Month total')}</span>
          <strong className="num text-xl">{formatINR(total)}</strong>
        </div>
        {byCategory.length > 1 && (
          <ul className="space-y-2">
            {byCategory.map(([c, v]) => (
              <li key={c}>
                <div className="flex justify-between text-sm"><span>{c}</span><span className="num">{formatINR(v)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(2, (v / total) * 100)}%` }} /></div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <OutboxList kind="expense" />
      {rows.length === 0 ? <Empty>{t('No expenses in this month.')}</Empty> : (
        <div className="rows">
          {rows.map((r) => (
            <div key={r.id} className="row flex-wrap">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.category}</span>
                <Meta><ShopTag shop={shopById.get(r.shop_id)} />{r.worker_id && <span className="chip bg-hover-2 text-foreground">{t('Workers')}</span>}<span className="whitespace-nowrap">{formatDate(r.date)}</span><span className="whitespace-nowrap">{formatTime(r.created_at)}</span>{r.note && <span>{r.note}</span>}</Meta>
              </span>
              <span className="num font-semibold whitespace-nowrap">{formatINR(Number(r.amount_paise))}</span>
              <span className="row-actions row-actions-3">
                {r.worker_id
                  ? <ProofButton kind="worker_payment" id={r.id} count={workerProofs.get(r.id) ?? 0} />
                  : <ProofButton kind="expense" id={r.id} count={expProofs.get(r.id) ?? 0} />}
                {r.worker_id
                  ? <Link href={`/workers/${r.worker_id}?month=${r.date.slice(0, 7)}`} className="icon-btn text-muted-foreground hover:text-foreground" title={t('Open worker')} aria-label={t('Open worker')}><HardHat aria-hidden /></Link>
                  : <>
                    <Link href={`/expenses?month=${month}${shop ? `&shop=${shop}` : ''}&edit=${r.id}`} className="icon-btn text-muted-foreground hover:text-foreground" title={t('Edit')} aria-label={t('Edit')}><Pencil aria-hidden /></Link>
                    <ActionButton action={deleteExpense} id={r.id} label={t('Delete')} danger confirm={t('Delete this expense?')} iconOnly icon={<Trash2 aria-hidden />} />
                  </>}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
