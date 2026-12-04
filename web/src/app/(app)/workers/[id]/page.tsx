import { Phone } from 'lucide-react';
import { notFound } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { Meta, MonthNav, PageHeader } from '@/components/kit';
import { maybe, must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { clockTime, formatDate, monthLabel, safeMonth } from '@/lib/month';
import { DAY_LABEL, type DayStatus, monthBalance, type Worker, type WorkerDay, type WorkerPayment } from '@/lib/salary';
import { createServerSupabase } from '@/lib/supabase/server';
import { deleteWorkerPayment } from '../actions';
import { k } from '@/lib/i18n';
import { DayEditor, WorkerForm, WorkerPaymentForm } from '../WorkerForms';
import { getT } from '@/lib/i18n/server';

const WEEKDAYS = [k('Sun'), k('Mon'), k('Tue'), k('Wed'), k('Thu'), k('Fri'), k('Sat')];
const TONE: Partial<Record<DayStatus, string>> = {
  absent: 'bg-pay-soft text-pay', half_day: 'bg-warn-soft text-warn', short: 'bg-warn-soft text-warn',
  overtime: 'bg-receive-soft text-receive', paid_leave: 'bg-gold/15 text-gold', off: 'bg-hover-2 text-muted-foreground',
};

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

  return (
    <div className="space-y-4">
      <PageHeader title={w.name} back={{ href: '/workers', label: t('Workers') }}
        sub={<span className="flex flex-wrap gap-x-4">
          <span>{formatINR(Number(w.monthly_salary_paise))} a month</span>
          <span>{clockTime(w.start_time)} to {clockTime(w.end_time)}</span>
          <span>{w.weekly_off === null ? t('No weekly off') : t('{day} off', { day: t(WEEKDAYS[w.weekly_off]) })}</span>
          {w.phone && <a href={`tel:${w.phone}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Phone className="size-4" aria-hidden />{w.phone}</a>}
        </span>} />

      <MonthNav month={month} path={`/workers/${id}`} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Earned so far')}</div><div className="num text-lg font-semibold">{formatINR(sheet.earned)}</div>
          {sheet.full !== sheet.earned && <div className="text-xs text-muted-foreground">{t('Full month')} {formatINR(sheet.full)}</div>}</div>
        <div className="card py-3"><div className="text-sm text-muted-foreground">{t('From earlier months')}</div><div className={`num text-lg font-semibold ${previous < 0 ? 'text-warn' : ''}`}>{formatINR(previous)}</div>
          <div className="text-xs text-muted-foreground">{previous < 0 ? 'extra advance, comes off now' : previous > 0 ? 'still unpaid' : 'settled'}</div></div>
        <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Advance (upaad)')}</div><div className="num text-lg font-semibold text-warn">−{formatINR(advances)}</div></div>
        <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Salary paid')}</div><div className="num text-lg font-semibold">−{formatINR(paid)}</div></div>
        <div className={`card col-span-2 py-3 lg:col-span-1 ${toPay > 0 ? 'border-pay/40 bg-pay-soft' : 'bg-receive-soft'}`}>
          <div className="text-sm text-muted-foreground">{toPay < 0 ? t('Extra advance') : t('Left to pay')}</div>
          <div className={`num text-2xl font-semibold ${toPay > 0 ? 'text-pay' : 'text-receive'}`}>{formatINR(Math.abs(toPay))}</div></div>
      </section>

      <p className="flex flex-wrap gap-2 text-sm text-muted-foreground">
        <span>{t('One day')} {formatINR(sheet.dayRate)} ({monthLabel(month)} has {sheet.rows.length} days), one hour {formatINR(sheet.hourRate)} ({sheet.shiftHours} h shift).</span>
        <span className="chip bg-hover-2">{c.present} present</span>
        {c.absent > 0 && <span className="chip bg-pay-soft text-pay">{c.absent} absent</span>}
        {c.half_day > 0 && <span className="chip bg-warn-soft text-warn">{c.half_day} half day</span>}
        {c.short_hours > 0 && <span className="chip bg-warn-soft text-warn">{c.short_hours} h short</span>}
        {c.overtime_hours > 0 && <span className="chip bg-receive-soft text-receive">{c.overtime_hours} h overtime</span>}
        {c.paid_leave > 0 && <span className="chip bg-gold/15 text-gold">{c.paid_leave} paid leave</span>}
      </p>

      <section className="space-y-3">
        <h2 className="section-title">{t('Days')}</h2>
        <p className="text-sm text-muted-foreground">{t('Every day is present unless you change it. Change only the days something happened.')}</p>
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="table min-w-[620px]">
            <thead><tr><th>{t('Date')}</th><th>{t('Day')}</th><th className="text-right">{t('Pay')}</th><th>{t('Change')}</th></tr></thead>
            <tbody>
              {sheet.rows.map((r) => {
                const wd = WEEKDAYS[new Date(`${r.date}T00:00:00Z`).getUTCDay()];
                const editable = r.status !== 'not_joined' && r.status !== 'left';
                return (
                  <tr key={r.date} className={r.date === today ? 'bg-gold/5' : ''}>
                    <td className="whitespace-nowrap">{formatDate(r.date)} <span className="text-xs text-muted-foreground">{t(wd)}</span></td>
                    <td>
                      <span className={`chip ${TONE[r.status] ?? 'bg-hover-2 text-muted-foreground'}`}>
                        {t(DAY_LABEL[r.status])}{r.hours ? ` ${r.hours} h` : ''}
                      </span>
                    </td>
                    <td className="num text-right">{r.status === 'future' || !editable ? '' : formatINR(r.paise)}</td>
                    <td>{editable && <DayEditor key={`${r.date}-${r.status}-${r.hours}`} workerId={w.id} date={r.date} status={r.status} hours={r.hours} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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

      <details className="space-y-3">
        <summary className="section-title cursor-pointer">{t('Worker details')}</summary>
        <div className="mt-3"><WorkerForm worker={w} /></div>
      </details>
    </div>
  );
}
