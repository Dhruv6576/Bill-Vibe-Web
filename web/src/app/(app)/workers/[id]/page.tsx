import { Clock3, IndianRupee, Phone } from 'lucide-react';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { Meta, MonthNav, PageHeader } from '@/components/kit';
import { maybe, must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { clockTime, formatDate, monthLabel, safeMonth } from '@/lib/month';
import { monthBalance, settlement, type Worker, type WorkerDay, type WorkerPayment } from '@/lib/salary';
import { createServerSupabase } from '@/lib/supabase/server';
import { deleteWorkerPayment } from '../actions';
import { k } from '@/lib/i18n';
import { AttendanceCalendar, WorkerForm, WorkerLeaving, WorkerPaymentForm } from '../WorkerForms';
import { getT } from '@/lib/i18n/server';

const WEEKDAYS = [k('Sun'), k('Mon'), k('Tue'), k('Wed'), k('Thu'), k('Fri'), k('Sat')];
export default async function WorkerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const t = await getT();
  const { id } = await params;
  const today = todayIST();
  const month = safeMonth((await searchParams).month, today.slice(0, 7));
  const supabase = await createServerSupabase();
  const [w, days, payments] = await Promise.all([
    supabase.from('worker').select('*').eq('id', id).maybeSingle().then((r) => maybe(r) as Worker | null),
    supabase.from('worker_day').select('date, kind, hours, note').eq('worker_id', id).then((r) => must(r) as WorkerDay[]),
    supabase.from('worker_payment').select('id, date, month, kind, amount_paise, mode, note').eq('worker_id', id).is('deleted_at', null).order('date')
      .then((r) => must(r) as (WorkerPayment & { id: string })[]),
  ]);
  if (!w) notFound();
  const { sheet, previous, advances, paid, toPay } = monthBalance(w, month, days, payments, today);
  const monthPays = payments.filter((p) => p.month === month);
  const c = sheet.count;

  const pct = sheet.full ? Math.min(100, Math.round((sheet.earned / sheet.full) * 100)) : 0;
  const chip = (n: number, label: string, tone: string) => n > 0 && <span className={`chip ${tone}`}>{n} {label}</span>;

  return (
    <div className="space-y-4">
      <PageHeader title={w.name} back={{ href: '/workers', label: t('Workers') }} />

      {/* Who: avatar, salary, timings, call */}
      <section className="card flex flex-wrap items-center gap-3 sm:gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,var(--gold-1),var(--gold-2))] text-lg font-bold text-[#141311]" aria-hidden>
          {w.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5"><IndianRupee className="size-4" aria-hidden /><b className="text-foreground">{formatINR(Number(w.monthly_salary_paise))}</b> {t('a month')}</div>
          <div className="flex items-center gap-1.5"><Clock3 className="size-4" aria-hidden />{clockTime(w.start_time)} – {clockTime(w.end_time)} · {w.weekly_off === null ? t('No weekly off') : t('{day} off', { day: t(WEEKDAYS[w.weekly_off]) })}</div>
        </div>
        {w.phone && <a href={`tel:${w.phone}`} className="btn"><Phone className="size-4" aria-hidden />{t('Call')}</a>}
      </section>

      <MonthNav month={month} path={`/workers/${id}`} />

      {/* Money for the month */}
      <section className={`card space-y-3 ${toPay > 0 ? 'border-pay/40' : ''}`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-sm text-muted-foreground">{toPay < 0 ? t('Extra advance') : t('Left to pay')} · {monthLabel(month)}</div>
            <div className={`num text-3xl font-semibold ${toPay > 0 ? 'text-pay' : 'text-receive'}`}>{formatINR(Math.abs(toPay))}</div>
          </div>
          <div className="text-right text-sm text-muted-foreground">
            {t('Earned so far')} <b className="num text-foreground">{formatINR(sheet.earned)}</b>
            <div className="text-xs">{t('Full month')} {formatINR(sheet.full)}</div>
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-hover-2" aria-hidden><div className="h-full rounded-full bg-[linear-gradient(90deg,var(--gold-1),var(--gold-2))]" style={{ width: `${pct}%` }} /></div>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div><dt className="text-muted-foreground">{t('From earlier months')}</dt><dd className={`num font-semibold ${previous < 0 ? 'text-warn' : ''}`}>{formatINR(previous)}</dd></div>
          <div><dt className="text-muted-foreground">{t('Advance (upaad)')}</dt><dd className="num font-semibold text-warn">−{formatINR(advances)}</dd></div>
          <div><dt className="text-muted-foreground">{t('Salary paid')}</dt><dd className="num font-semibold">−{formatINR(paid)}</dd></div>
        </dl>
      </section>

      {/* Attendance calendar */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="section-title">{t('Attendance')}</h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="chip bg-receive-soft text-receive">{c.present} {t('present')}</span>
            {chip(c.absent, t('absent'), 'bg-pay-soft text-pay')}
            {chip(c.half_day, t('half day'), 'bg-warn-soft text-warn')}
            {chip(c.short_hours, t('h short'), 'bg-warn-soft text-warn')}
            {chip(c.overtime_hours, t('h overtime'), 'bg-sky-500/15 text-sky-700 dark:text-sky-300')}
            {chip(c.paid_leave, t('paid leave'), 'bg-gold/15 text-gold')}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{t('Every day counts as present. Tap a day only when something was different.')}</p>
        <AttendanceCalendar workerId={w.id} rows={sheet.rows} today={today} />
        <p className="text-xs text-muted-foreground">{t('One day')} {formatINR(sheet.dayRate)} ({sheet.rows.length} {t('days')}), {t('one hour')} {formatINR(sheet.hourRate)} ({sheet.shiftHours} h {t('shift')}).</p>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Advance and salary payments')}</h2>
        {monthPays.length > 0 && (
          <div className="rows">
            {monthPays.map((p) => (
              <div key={p.id} className="row flex-wrap">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.kind === 'advance' ? t('Advance (upaad)') : t('Salary payment')}</span>
                  <Meta><span>{formatDate(p.date)}</span><span className="capitalize">{p.mode}</span>{p.note && <span>{p.note}</span>}</Meta>
                </span>
                <span className="num font-semibold">{formatINR(Number(p.amount_paise))}</span>
                <ActionButton action={deleteWorkerPayment} id={p.id} label={t('Delete')} danger quiet confirm={t('Delete this payment?')} />
              </div>
            ))}
          </div>
        )}
        <WorkerPaymentForm workerId={w.id} month={month} toPay={toPay} />
      </section>

      <WorkerLeaving worker={w} owed={settlement(w, days, payments, today)} />

      <details className="space-y-3">
        <summary className="section-title cursor-pointer">{t('Worker details')}</summary>
        <div className="mt-3"><WorkerForm worker={w} /></div>
      </details>
    </div>
  );
}
