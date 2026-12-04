import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { clockTime, monthLabel } from '@/lib/month';
import { monthBalance, type Worker, type WorkerDay, type WorkerPayment } from '@/lib/salary';
import { createServerSupabase } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';

export default async function WorkersPage() {
  const t = await getT();
  const today = todayIST();
  const month = today.slice(0, 7);
  const supabase = await createServerSupabase();
  const [workers, days, payments] = await Promise.all([
    supabase.from('worker').select('*').is('deleted_at', null).order('name').then((r) => must(r) as Worker[]),
    supabase.from('worker_day').select('worker_id, date, kind, hours').then((r) => must(r) as (WorkerDay & { worker_id: string })[]),
    supabase.from('worker_payment').select('worker_id, date, month, kind, amount_paise').is('deleted_at', null).then((r) => must(r) as (WorkerPayment & { worker_id: string })[]),
  ]);
  const rows = workers.map((w) => ({
    w, ...monthBalance(w, month, days.filter((d) => d.worker_id === w.id), payments.filter((p) => p.worker_id === w.id), today),
  }));
  const active = rows.filter((r) => !r.w.left_on || r.w.left_on >= `${month}-01`);
  const total = (k: 'toPay' | 'advances') => active.reduce((t, r) => t + r[k], 0);
  const earned = active.reduce((t, r) => t + r.sheet.earned, 0);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Workers')} sub={`Salary and attendance, ${monthLabel(month)}`}>
        <Link href="/workers/new" className="btn btn-primary"><Plus aria-hidden />{t('Add worker')}</Link>
      </PageHeader>

      {rows.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Earned so far')}</div><div className="num text-lg font-semibold">{formatINR(earned)}</div></div>
          <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Advances this month')}</div><div className="num text-lg font-semibold text-warn">{formatINR(total('advances'))}</div></div>
          <div className="card py-3"><div className="text-sm text-muted-foreground">{t('Left to pay')}</div><div className="num text-lg font-semibold text-pay">{formatINR(total('toPay'))}</div></div>
        </div>
      )}

      {rows.length === 0 ? (
        <Empty action={<Link href="/workers/new" className="btn btn-primary"><Plus aria-hidden />{t('Add your first worker')}</Link>}>
          No workers yet. Add each worker with salary and timings; attendance then runs by itself.
        </Empty>
      ) : (
        <div className="rows">
          {rows.map(({ w, sheet, advances, toPay }) => (
            <Link key={w.id} href={`/workers/${w.id}`} className="row">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{w.name}{w.left_on && <span className="chip ml-2 bg-hover-2 text-muted-foreground">{t('Left')}</span>}</span>
                <Meta>
                  <span>{formatINR(Number(w.monthly_salary_paise))} a month</span>
                  <span>{clockTime(w.start_time)} to {clockTime(w.end_time)}</span>
                  {sheet.count.absent > 0 && <span className="text-pay">{sheet.count.absent} absent</span>}
                  {advances > 0 && <span className="text-warn">{t('Advance')} {formatINR(advances)}</span>}
                </Meta>
              </span>
              <span className="text-right">
                <span className={`num block font-semibold ${toPay < 0 ? 'text-warn' : ''}`}>{formatINR(Math.abs(toPay))}</span>
                <span className="text-xs text-muted-foreground">{toPay < 0 ? 'extra advance' : 'to pay'}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
