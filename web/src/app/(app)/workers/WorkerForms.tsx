'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { formatINR, groupINR, moneyTyping } from '@/lib/gst';
import type { Business } from '@/lib/types';
import { DAY_LABEL, type DayKind, type DayRow, type DayStatus, type Worker } from '@/lib/salary';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSave } from '@/lib/useSave';
import { markWorkerLeft, removeWorker, saveWorker, saveWorkerPayment, setWorkerDay, undoWorkerLeft } from './actions';
import { formatDate as formatDateLong } from '@/lib/month';
import { k } from '@/lib/i18n';
import { useT } from '@/components/I18n';
import { ShopSelect } from '@/components/MoneyForms';

const WEEKDAYS = [k('Sunday'), k('Monday'), k('Tuesday'), k('Wednesday'), k('Thursday'), k('Friday'), k('Saturday')];
const rupeeText = (p?: number) => (p ? groupINR(String(p / 100)) : '');
const hhmm = (t?: string) => (t ? t.slice(0, 5) : '');

export function WorkerForm({ worker }: { worker?: Worker }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveWorker);
  const [id] = useState(() => worker?.id ?? crypto.randomUUID());
  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ id, input: formObject(e.currentTarget) });
        if (r.ok) router.push(`/workers/${r.data.id}`);
      }}
    >
      <TextField label={t('Worker name')} name="name" defaultValue={worker?.name} required autoFocus={!worker} />
      <TextField label={t('Mobile')} name="phone" defaultValue={worker?.phone ?? ''} inputMode="tel" />
      <label className="field rounded-xl border-2 border-gold/60 bg-gold/10 p-3">
        <span className="font-semibold text-gold">{t('Monthly salary ₹')}</span>
        <input name="salary" defaultValue={rupeeText(Number(worker?.monthly_salary_paise ?? 0))} inputMode="decimal" onChange={moneyTyping} required />
      </label>
      <label className="field">
        <span>{t('Weekly off (paid)')}</span>
        <select name="weekly_off" defaultValue={worker ? (worker.weekly_off === null ? 'none' : String(worker.weekly_off)) : '0'}>
          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{t(d)}</option>)}
          <option value="none">{t('No weekly off')}</option>
        </select>
      </label>
      <TextField label={t('Entry time')} name="start_time" type="time" defaultValue={hhmm(worker?.start_time) || '09:00'} required />
      <TextField label={t('Exit time')} name="end_time" type="time" defaultValue={hhmm(worker?.end_time) || '19:00'} required />
      <TextField label={t('Joined on')} name="joined_on" type="date" defaultValue={worker?.joined_on ?? todayIST()} required />
      <TextField label={t('Left on (only if he left)')} name="left_on" type="date" defaultValue={worker?.left_on ?? ''} />
      <div className="sm:col-span-2"><TextField label={t('Note')} name="note" defaultValue={worker?.note ?? ''} placeholder={t('Optional')} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{worker ? t('Save changes') : t('Add worker')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

const CHOICES: [DayKind, string][] = [
  ['present', k('Present')], ['absent', k('Absent')], ['half_day', k('Half day')], ['short', k('Left early / late (hours)')],
  ['overtime', k('Overtime (hours)')], ['paid_leave', k('Paid leave')],
];

/** Advance (upaad) or salary payment against a month. */
export function WorkerPaymentForm({ workerId, month, toPay, shops }: { workerId: string; month: string; toPay: number; shops: Pick<Business, 'id' | 'name' | 'short_name'>[] }) {
  const t = useT();
  const save = useSave(saveWorkerPayment);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<'advance' | 'salary'>('advance');
  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id, worker_id: workerId, kind });
        if (r.ok) { form.reset(); setId(crypto.randomUUID()); }
      }}
    >
      <div className="seg sm:col-span-3" role="group" aria-label={t('Payment type')}>
        {([['advance', t('Advance (upaad)')], ['salary', t('Salary payment')]] as const).map(([v, l]) => (
          <a key={v} href="#" aria-current={kind === v ? 'true' : undefined} onClick={(e) => { e.preventDefault(); setKind(v); }}>{l}</a>
        ))}
      </div>
      <label className="field">
        <span>{t('Amount ₹')}</span>
        <input name="amount" inputMode="decimal" onChange={moneyTyping} required defaultValue={kind === 'salary' && toPay > 0 ? groupINR(String(toPay / 100)) : ''} key={kind} />
        {kind === 'salary' && toPay > 0 && <span className="mt-1 text-xs text-muted-foreground">{t('Left to pay')} {formatINR(toPay)}</span>}
      </label>
      <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
      <label className="field">
        <span>{t('Counts against month')}</span>
        <input name="month" type="month" defaultValue={month} required />
      </label>
      <label className="field">
        <span>{t('Paid by')}</span>
        <select name="mode" defaultValue="cash">
          <option value="cash">{t('Cash')}</option><option value="upi">UPI</option><option value="bank">{t('Bank transfer')}</option><option value="cheque">{t('Cheque')}</option>
        </select>
      </label>
      <div className="sm:col-span-2"><TextField label={t('Note')} name="note" placeholder={t('Optional')} /></div>
      <div className="sm:col-span-3"><ShopSelect shops={shops} defaultShop={2} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-gold font-semibold" disabled={save.state === 'saving'}>{kind === 'advance' ? t('Save advance') : t('Save salary payment')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

// ---------- attendance calendar ----------
// Each status: cell tint, badge colour, short text (phone) and word (wider screens).
const CELL: Record<DayStatus, { short: string; word: string; cell: string; badge: string }> = {
  present: { short: k('P'), word: k('Present'), cell: 'bg-receive-soft/40 border-receive/25', badge: 'bg-receive text-white' },
  absent: { short: k('A'), word: k('Absent'), cell: 'bg-pay-soft border-pay/40', badge: 'bg-pay text-white' },
  half_day: { short: '½', word: k('Half day'), cell: 'bg-warn-soft border-warn/40', badge: 'bg-warn text-white' },
  short: { short: '−', word: k('Short'), cell: 'bg-warn-soft border-warn/40', badge: 'bg-warn text-white' },
  overtime: { short: '+', word: k('Overtime'), cell: 'bg-sky-500/10 border-sky-500/40', badge: 'bg-sky-600 text-white' },
  paid_leave: { short: k('PL'), word: k('Paid leave'), cell: 'bg-gold/10 border-gold/40', badge: 'bg-[linear-gradient(180deg,var(--gold-1),var(--gold-2))] text-[#141311]' },
  off: { short: k('Off'), word: k('Off'), cell: 'bg-hover-2 border-transparent', badge: 'bg-foreground/10 text-muted-foreground' },
  off_unpaid: { short: k('Off'), word: k('Off, unpaid'), cell: 'bg-pay-soft/40 border-pay/25', badge: 'bg-pay/20 text-pay' },
  future: { short: '', word: '', cell: 'bg-card border-border', badge: '' },
  not_joined: { short: '', word: '', cell: 'bg-transparent border-transparent opacity-40', badge: '' },
  left: { short: '×', word: k('Left'), cell: 'bg-pay-soft/30 border-transparent opacity-70', badge: 'bg-pay/20 text-pay' }, // after leaving: never paid
};
const DOW = [k('Sun'), k('Mon'), k('Tue'), k('Wed'), k('Thu'), k('Fri'), k('Sat')];
const LEGEND: DayStatus[] = ['present', 'absent', 'half_day', 'short', 'overtime', 'paid_leave', 'off', 'off_unpaid'];

/** Month as a calendar. Tap a day to change it: the choice saves at once (hours on Save). */
export function AttendanceCalendar({ workerId, rows, today, weeklyOff }: { workerId: string; rows: DayRow[]; today: string; weeklyOff: number | null }) {
  const t = useT();
  const save = useSave(setWorkerDay);
  const [open, setOpen] = useState<DayRow | null>(null);
  const [kind, setKind] = useState<DayKind>('present');
  const [h, setH] = useState('');
  const lead = rows.length ? new Date(`${rows[0].date}T00:00:00Z`).getUTCDay() : 0;
  const pick = (r: DayRow) => {
    if (r.status === 'not_joined' || r.status === 'left') return;
    setOpen(r);
    setKind(r.status === 'off' || r.status === 'off_unpaid' || r.status === 'future' ? 'present' : (r.status as DayKind));
    setH(r.hours ? String(r.hours) : '');
  };
  const choose = async (k: DayKind, hrs = '') => {
    if (!open) return;
    setKind(k);
    if ((k === 'short' || k === 'overtime') && !hrs) return; // wait for hours
    const r = await save.run({ worker_id: workerId, date: open.date, kind: k, hours: hrs });
    if (r.ok) setOpen(null);
  };
  const needsHours = kind === 'short' || kind === 'overtime';
  const dayName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <div className="space-y-3">
      <div className="mx-auto max-w-3xl rounded-2xl border bg-card p-2 sm:p-4">
        <div className="grid grid-cols-7 gap-1 pb-1.5 text-center text-[11px] font-semibold text-muted-foreground uppercase sm:gap-2 sm:text-xs">
          {DOW.map((d, i) => <div key={d} className={i === weeklyOff ? 'text-gold' : ''}>{t(d)}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: lead }, (_, i) => <div key={`b${i}`} />)}
          {rows.map((r) => {
            // A future weekly off still reads "Off" (faded), so the month can be planned.
            const futureOff = r.status === 'future' && new Date(`${r.date}T00:00:00Z`).getUTCDay() === weeklyOff;
            const c = CELL[futureOff ? 'off' : r.status];
            const locked = r.status === 'not_joined' || r.status === 'left';
            const hrs = r.hours && (r.status === 'short' || r.status === 'overtime') ? `${r.hours}h` : '';
            return (
              <button key={r.date} type="button" disabled={locked} onClick={() => pick(r)}
                aria-label={`${dayName(r.date)}: ${t(DAY_LABEL[r.status])}${r.hours ? ` ${r.hours} h` : ''}`}
                className={`flex h-14 flex-col justify-between rounded-xl border p-1 text-left transition active:scale-95 sm:h-[72px] sm:p-1.5 ${c.cell} ${futureOff ? 'opacity-60' : ''} ${r.date === today ? 'ring-2 ring-gold ring-offset-2 ring-offset-card' : ''} ${locked ? 'cursor-default' : 'hover:border-foreground/30'}`}>
                <span className="flex items-baseline justify-between gap-0.5">
                  <span className={`px-0.5 text-xs font-semibold tabular-nums sm:text-sm ${r.date === today ? 'text-gold' : ''}`}>{Number(r.date.slice(8))}</span>
                  {/* That day's pay (rupees). Nothing for days not yet come or not counted. */}
                  {!locked && r.status !== 'future' && <span className={`truncate rounded-md px-1 text-[11px] leading-5 font-bold tabular-nums sm:px-1.5 sm:text-sm ${r.paise ? 'bg-gold/15 text-gold' : 'bg-pay/15 text-pay'}`}>₹{Math.round(r.paise / 100)}</span>}
                </span>
                {c.badge && (
                  <span className={`rounded-md py-0.5 text-center text-[10px] leading-tight font-bold sm:text-[11px] ${c.badge}`}>
                    <span className="sm:hidden">{t(c.short)}{hrs}</span>
                    <span className="hidden sm:inline">{t(c.word)}{hrs ? ` ${hrs}` : ''}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mx-auto flex max-w-3xl flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        {LEGEND.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={`grid h-5 min-w-6 place-items-center rounded-md px-1 text-[10px] font-bold ${CELL[s].badge}`}>{t(CELL[s].short)}</span>{t(DAY_LABEL[s])}
          </span>
        ))}
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{open ? dayName(open.date) : ''}</DialogTitle>
            <DialogDescription>
              {open && open.status !== 'future' ? `${t(DAY_LABEL[open.status])}${open.hours ? ` ${open.hours} h` : ''} · ${formatINR(open.paise)}` : t('Tap what happened on this day.')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {CHOICES.map(([v, l]) => (
              <button key={v} type="button" disabled={save.state === 'saving'} onClick={() => choose(v, v === 'short' || v === 'overtime' ? h : '')}
                className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-sm font-semibold ${kind === v ? `${CELL[v].cell} ring-2 ring-foreground/40` : 'border-border hover:bg-hover-2'}`}>
                <span className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${CELL[v].badge}`}>{t(CELL[v].short)}</span>{t(l)}
              </button>
            ))}
          </div>
          {needsHours && (
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (h) choose(kind, h); }}>
              <label className="field flex-1">
                <span>{kind === 'short' ? t('Hours missed') : t('Extra hours')}</span>
                <input autoFocus inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} placeholder="2" />
              </label>
              <button className="btn btn-primary h-10" disabled={!h || save.state === 'saving'}>{t('Save')}</button>
            </form>
          )}
          {save.state === 'saving' && <p className="text-sm text-muted-foreground">{t('Saving…')}</p>}
          {save.state === 'error' && <p className="text-sm text-pay">{save.error}</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** "He has gone" with the last working day; once he left: still-to-pay, settle and remove, or undo. */
export function WorkerLeaving({ worker, owed }: { worker: Worker; owed: number }) {
  const t = useT();
  const router = useRouter();
  const left = useSave(markWorkerLeft);
  const back = useSave(undoWorkerLeft);
  const remove = useSave(removeWorker);
  const [date, setDate] = useState(todayIST());
  const [asking, setAsking] = useState(false);
  const [backOn, setBackOn] = useState(todayIST());
  const [askBack, setAskBack] = useState(false);
  if (!worker.left_on) {
    return (
      <section className="card space-y-3">
        <h2 className="font-semibold">{t('Has he left the job?')}</h2>
        <p className="text-sm text-muted-foreground">{t('Choose his last working day. After it, every day is unpaid. What he earned until then stays to pay until you settle.')}</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="field"><span>{t('Last working day')}</span>
            <input type="date" value={date} min={worker.joined_on} onChange={(e) => setDate(e.target.value)} /></label>
          {asking ? (
            <>
              <button type="button" className="btn border-pay/40 text-pay" disabled={left.state === 'saving'} onClick={async () => { const r = await left.run({ id: worker.id, date }); if (r.ok) setAsking(false); }}>
                {left.state === 'saving' ? t('Saving…') : t('Yes, he left')}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setAsking(false)}>{t('Cancel')}</button>
            </>
          ) : <button type="button" className="btn" onClick={() => setAsking(true)}>{t('He left')}</button>}
        </div>
        {left.state === 'error' && <p className="text-sm text-pay">{left.error}</p>}
      </section>
    );
  }
  const settled = owed === 0;
  return (
    <section className={`card space-y-3 ${settled ? 'border-receive/40' : 'border-warn/40 bg-warn-soft/30'}`}>
      <h2 className="font-semibold">{t('Left on {date}', { date: formatDateLong(worker.left_on) })}</h2>
      <p className="text-sm text-muted-foreground">
        {settled ? t('Fully settled. You can remove him from the list.')
          : owed > 0 ? t('Still to pay him {amount}. Pay it as a salary payment, then remove him.', { amount: formatINR(owed) })
          : t('He has {amount} extra advance. Settle it, then remove him.', { amount: formatINR(-owed) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={!settled || remove.state === 'saving'}
          onClick={async () => { const r = await remove.run(worker.id); if (r.ok) router.push('/workers'); }}>
          {remove.state === 'saving' ? t('Saving…') : t('Settled: remove worker')}
        </button>
        {!askBack && <button type="button" className="btn btn-quiet" onClick={() => setAskBack(true)}>{t('He came back')}</button>}
      </div>
      {askBack && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="field"><span>{t('Came back on')}</span>
            <input type="date" value={backOn} onChange={(e) => setBackOn(e.target.value)} /></label>
          <button type="button" className="btn btn-primary" disabled={back.state === 'saving' || !backOn}
            onClick={async () => { const r = await back.run({ id: worker.id, date: backOn }); if (r.ok) setAskBack(false); }}>
            {back.state === 'saving' ? t('Saving…') : t('Save')}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setAskBack(false)}>{t('Cancel')}</button>
        </div>
      )}
      {(remove.state === 'error' || back.state === 'error') && <p className="text-sm text-pay">{remove.error ?? back.error}</p>}
    </section>
  );
}
