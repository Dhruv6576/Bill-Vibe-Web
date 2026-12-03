'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import type { DayKind, DayStatus, Worker } from '@/lib/salary';
import { useSave } from '@/lib/useSave';
import { saveWorker, saveWorkerPayment, setWorkerDay } from './actions';
import { k } from '@/lib/i18n';
import { useT } from '@/components/I18n';

const WEEKDAYS = [k('Sunday'), k('Monday'), k('Tuesday'), k('Wednesday'), k('Thursday'), k('Friday'), k('Saturday')];
const rupeeText = (p?: number) => (p ? String(p / 100) : '');
const hhmm = (t?: string) => (t ? t.slice(0, 5) : '');

export function WorkerForm({ worker }: { worker?: Worker }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveWorker);
  const [id] = useState(() => worker?.id ?? crypto.randomUUID());
  return (
    <form
      className="card grid gap-4 sm:grid-cols-2"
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
        <input name="salary" defaultValue={rupeeText(Number(worker?.monthly_salary_paise ?? 0))} inputMode="decimal" required />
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

/** One day's status. Changing it saves at once; hours save when you leave the box or press Enter. */
export function DayEditor({ workerId, date, status, hours }: { workerId: string; date: string; status: DayStatus; hours: number | null }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(setWorkerDay);
  const shown: DayKind = status === 'off' || status === 'future' ? 'present' : (status as DayKind);
  const [kind, setKind] = useState<DayKind>(shown);
  const [h, setH] = useState(hours ? String(hours) : '');
  const needsHours = kind === 'short' || kind === 'overtime';
  const run = async (k: DayKind, hrs: string) => {
    const r = await save.run({ worker_id: workerId, date, kind: k, hours: hrs });
    if (r.ok) router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={`Attendance on ${date}`} value={kind} className="input h-9 w-auto py-0 text-sm"
        onChange={(e) => { const k = e.target.value as DayKind; setKind(k); if (k !== 'short' && k !== 'overtime') run(k, ''); }}>
        {CHOICES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
      </select>
      {needsHours && (
        <input aria-label={t('Hours')} inputMode="decimal" placeholder={t('Hours')} value={h} className="input h-9 w-20 text-right text-sm"
          onChange={(e) => setH(e.target.value)} onBlur={() => h && run(kind, h)} onKeyDown={(e) => { if (e.key === 'Enter' && h) run(kind, h); }} />
      )}
      {save.state === 'saving' && <span className="text-xs text-muted-foreground">{t('Saving…')}</span>}
      {save.state === 'error' && <span className="text-xs text-pay">{save.error}</span>}
    </div>
  );
}

/** Advance (upaad) or salary payment against a month. */
export function WorkerPaymentForm({ workerId, month, toPay }: { workerId: string; month: string; toPay: number }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveWorkerPayment);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<'advance' | 'salary'>('advance');
  return (
    <form
      className="card grid gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id, worker_id: workerId, kind });
        if (r.ok) { form.reset(); setId(crypto.randomUUID()); router.refresh(); }
      }}
    >
      <div className="seg sm:col-span-3" role="group" aria-label={t('Payment type')}>
        {([['advance', t('Advance (upaad)')], ['salary', t('Salary payment')]] as const).map(([v, l]) => (
          <a key={v} href="#" aria-current={kind === v ? 'true' : undefined} onClick={(e) => { e.preventDefault(); setKind(v); }}>{l}</a>
        ))}
      </div>
      <label className="field">
        <span>{t('Amount ₹')}</span>
        <input name="amount" inputMode="decimal" required defaultValue={kind === 'salary' && toPay > 0 ? String(toPay / 100) : ''} key={kind} />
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
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-gold font-semibold" disabled={save.state === 'saving'}>{t('Save')} {kind === 'advance' ? 'advance' : 'salary payment'}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
