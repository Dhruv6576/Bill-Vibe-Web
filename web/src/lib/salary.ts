import { k } from './i18n';

// Monthly-salary maths for workers. Every working day is present unless an exception says otherwise.
// One day = salary ÷ days in the month (the weekly off is paid). One hour = one day ÷ shift hours.

export type Worker = {
  id: string; name: string; phone: string | null; monthly_salary_paise: number; start_time: string; end_time: string;
  weekly_off: number | null; joined_on: string; left_on: string | null; note: string | null; deleted_at?: string | null;
};
export type DayKind = 'present' | 'absent' | 'half_day' | 'short' | 'overtime' | 'paid_leave';
export type WorkerDay = { date: string; kind: DayKind; hours: number | null; note?: string | null };
export type WorkerPayment = { id?: string; date: string; month: string; kind: 'advance' | 'salary'; amount_paise: number; mode?: string; note?: string | null };

export type DayStatus = DayKind | 'off' | 'not_joined' | 'left' | 'future';
export type DayRow = { date: string; status: DayStatus; hours: number | null; note: string | null; paise: number };

export const DAY_LABEL: Record<DayStatus, string> = {
  present: k('Present'), absent: k('Absent'), half_day: k('Half day'), short: k('Left early / late'), overtime: k('Overtime'),
  paid_leave: k('Paid leave'), off: k('Weekly off (paid)'), not_joined: k('Before joining'), left: k('After leaving'), future: k('Not yet'),
};

const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const shiftHours = (w: Pick<Worker, 'start_time' | 'end_time'>) => (minutes(w.end_time) - minutes(w.start_time)) / 60;
export const daysInMonth = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const nextMonth = (m: string) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)); return d.toISOString().slice(0, 7); };

/** One month for one worker: each day, and what was earned. `today` decides which days have happened. */
export function monthSheet(w: Worker, month: string, days: WorkerDay[], today: string) {
  const dim = daysInMonth(month);
  const salary = Number(w.monthly_salary_paise);
  const dayRate = salary / dim;
  const hours = shiftHours(w);
  const hourRate = hours > 0 ? dayRate / hours : 0;
  const byDate = new Map(days.map((d) => [d.date, d]));

  const value = (kind: DayKind | 'off', h: number | null) => {
    switch (kind) {
      case 'absent': return 0;
      case 'half_day': return dayRate / 2;
      case 'short': return Math.max(0, dayRate - Number(h) * hourRate);
      case 'overtime': return dayRate + Number(h) * hourRate;
      default: return dayRate; // present, paid leave, weekly off
    }
  };

  let earned = 0;
  let full = 0;
  const count = { present: 0, absent: 0, half_day: 0, short_hours: 0, overtime_hours: 0, paid_leave: 0, off: 0 };
  const rows: DayRow[] = [];
  for (let d = 1; d <= dim; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const ex = byDate.get(date);
    if (date < w.joined_on) { rows.push({ date, status: 'not_joined', hours: null, note: null, paise: 0 }); continue; }
    if (w.left_on && date > w.left_on) { rows.push({ date, status: 'left', hours: null, note: null, paise: 0 }); continue; }
    const isOff = w.weekly_off !== null && weekday(date) === w.weekly_off;
    const kind: DayKind | 'off' = ex && ex.kind !== 'present' ? ex.kind : isOff ? 'off' : 'present';
    const v = value(kind, ex?.hours ?? null);
    full += v;
    if (date > today) { rows.push({ date, status: 'future', hours: ex?.hours ?? null, note: ex?.note ?? null, paise: 0 }); continue; }
    earned += v;
    if (kind === 'short') count.short_hours += Number(ex!.hours);
    else if (kind === 'overtime') { count.overtime_hours += Number(ex!.hours); count.present++; }
    else if (kind === 'present') count.present++;
    else count[kind]++;
    rows.push({ date, status: kind, hours: ex?.hours ?? null, note: ex?.note ?? null, paise: Math.round(v) });
  }
  return { month, dayRate: Math.round(dayRate), hourRate: Math.round(hourRate), shiftHours: hours, rows, count, earned: Math.round(earned), full: Math.round(full) };
}

/**
 * Money for one month, with everything before it carried in:
 * previous = earned − paid for all months before; toPay = previous + earned this month − paid this month.
 * A negative toPay is advance given beyond what was earned; it comes off the next month.
 */
export function monthBalance(w: Worker, month: string, days: WorkerDay[], payments: WorkerPayment[], today: string) {
  let previous = 0;
  for (let m = w.joined_on.slice(0, 7); m < month; m = nextMonth(m)) {
    previous += monthSheet(w, m, days.filter((d) => d.date.startsWith(m)), today).earned;
  }
  previous -= payments.filter((p) => p.month < month).reduce((t, p) => t + Number(p.amount_paise), 0);
  const sheet = monthSheet(w, month, days.filter((d) => d.date.startsWith(month)), today);
  const mine = payments.filter((p) => p.month === month);
  const advances = mine.filter((p) => p.kind === 'advance').reduce((t, p) => t + Number(p.amount_paise), 0);
  const paid = mine.filter((p) => p.kind === 'salary').reduce((t, p) => t + Number(p.amount_paise), 0);
  return { sheet, previous, advances, paid, toPay: previous + sheet.earned - advances - paid };
}

/** What is still owed to a worker who left, across all months (positive = we owe him, negative = extra advance). */
export function settlement(w: Worker, days: WorkerDay[], payments: WorkerPayment[], today: string): number {
  const last = [w.left_on ?? today, ...payments.map((p) => `${p.month}-01`)].map((d) => d.slice(0, 7)).sort().at(-1)!;
  return monthBalance(w, last, days, payments, today).toPay;
}
