import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { clockTime, monthEnd, monthLabel, safeMonth } from '@/lib/month';
import { DAY_LABEL, monthBalance, type Worker, type WorkerDay, type WorkerPayment } from '@/lib/salary';
import { createServerSupabase } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';

export default async function WorkersPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const t = await getT();
  const today = todayIST();
  const thisMonth = today.slice(0, 7);
  const month = safeMonth((await searchParams).month, thisMonth);
  const end = monthEnd(month);
  const supabase = await createServerSupabase();
  const [workers, days, payments] = await Promise.all([
    supabase.from('worker').select('*').is('deleted_at', null).order('name').then((r) => must(r) as Worker[]),
    supabase.from('worker_day').select('worker_id, date, kind, hours').then((r) => must(r) as (WorkerDay & { worker_id: string })[]),
    supabase.from('worker_payment').select('worker_id, date, month, kind, amount_paise').is('deleted_at', null).then((r) => must(r) as (WorkerPayment & { worker_id: string })[]),
  ]);
  const rows = workers.map((w) => ({
    w, ...monthBalance(w, month, days.filter((d) => d.worker_id === w.id), payments.filter((p) => p.worker_id === w.id), today),
  // Workers who joined after this month are not part of it, unless money was paid against it.
  })).filter((r) => month === thisMonth || r.w.joined_on <= end || r.advances > 0 || r.paid > 0);
  const earnedLabel = month < thisMonth ? t('Earned') : t('Earned so far');
  const total = (k: 'toPay' | 'advances') => rows.reduce((t, r) => t + r[k], 0);
  const earned = rows.reduce((t, r) => t + r.sheet.earned, 0);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Workers')} sub={t('Salary and attendance, {month}', { month: monthLabel(month) })}>
        <Link href="/workers/new" className="btn btn-primary"><Plus aria-hidden />{t('Add worker')}</Link>
      </PageHeader>

      {workers.length > 0 && (
        <div className="toolbar">
          <MonthNav month={month} path="/workers" />
          {month !== thisMonth && <Link href="/workers" prefetch className="btn">{t('This month')}</Link>}
        </div>
      )}

      {rows.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card min-w-0 py-3"><div className="text-xs text-muted-foreground sm:text-sm">{earnedLabel}</div><div className="num text-base font-semibold sm:text-lg">{formatINR(earned)}</div></div>
          <div className="card min-w-0 py-3"><div className="text-xs text-muted-foreground sm:text-sm">{t('Advances this month')}</div><div className="num text-base font-semibold sm:text-lg text-warn">{formatINR(total('advances'))}</div></div>
          <div className="card min-w-0 py-3"><div className="text-xs text-muted-foreground sm:text-sm">{total('toPay') < 0 ? t('Extra advance') : t('Left to pay')}</div><div className={`num text-base font-semibold sm:text-lg ${total('toPay') < 0 ? 'text-warn' : 'text-pay'}`}>{formatINR(Math.abs(total('toPay')))}</div></div>
        </div>
      )}

      {workers.length > 0 && rows.length === 0 ? <Empty>{t('No worker had joined by this month.')}</Empty> : rows.length === 0 ? (
        <Empty action={<Link href="/workers/new" className="btn btn-primary"><Plus aria-hidden />{t('Add your first worker')}</Link>}>
          No workers yet. Add each worker with salary and timings; attendance then runs by itself.
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map(({ w, sheet, advances, paid, toPay }) => {
            const todayRow = sheet.rows.find((r) => r.date === today);
            const pct = sheet.full ? Math.min(100, Math.round((sheet.earned / sheet.full) * 100)) : 0;
            return (
              <Link key={w.id} href={`/workers/${w.id}?month=${month}`} className="card flex flex-col gap-3 transition-colors hover:bg-hover">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,var(--gold-1),var(--gold-2))] font-bold text-[#141311]" aria-hidden>
                    {w.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{w.name}{w.left_on && w.left_on <= end && <span className="chip ml-2 bg-hover-2 text-muted-foreground">{t('Left')}</span>}</span>
                    <span className="text-sm text-muted-foreground">{formatINR(Number(w.monthly_salary_paise))} · {clockTime(w.start_time)} – {clockTime(w.end_time)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`num block text-base font-semibold sm:text-lg ${toPay > 0 ? 'text-pay' : toPay < 0 ? 'text-warn' : ''}`}>{formatINR(Math.abs(toPay))}</span>
                    <span className="text-xs text-muted-foreground">{toPay < 0 ? t('extra advance') : t('to pay')}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-hover-2" aria-hidden><div className="h-full rounded-full bg-[linear-gradient(90deg,var(--gold-1),var(--gold-2))]" style={{ width: `${pct}%` }} /></div>
                <Meta>
                  {todayRow && <span>{t('Today')}: <b className="text-foreground">{t(DAY_LABEL[todayRow.status])}</b></span>}
                  <span>{earnedLabel} {formatINR(sheet.earned)}</span>
                  {sheet.count.absent > 0 && <span className="text-pay">{sheet.count.absent} {t('absent')}</span>}
                  {advances > 0 && <span className="text-warn">{t('Advance')} {formatINR(advances)}</span>}
                  {paid > 0 && <span>{t('Salary paid')} {formatINR(paid)}</span>}
                </Meta>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
