import { k } from './i18n';

// Monthly-salary maths for workers. Every working day is present unless an exception says otherwise.
// One day = salary ÷ days in the month. One hour = one day ÷ shift hours.
// The weekly off is paid only when he was not absent on any working day of that week before it (from the
// month's 1st or the previous weekly off). Paid leave, half day, short and overtime count as present.

export type Worker = {
  id: string; name: string; phone: string | null; monthly_salary_paise: number; start_time: string; end_time: string;
  weekly_off: number | null; joined_on: string; left_on: string | null; note: string | null; deleted_at?: string | null;
  /** Earlier gaps: he left after `left` and came back on `back`. Days in between are unpaid, shown as Left. */
  away?: { left: string; back: string }[] | null;
};
export type DayKind = 'present' | 'absent' | 'half_day' | 'short' | 'overtime' | 'paid_leave';
export type WorkerDay = { date: string; kind: DayKind; hours: number | null; note?: string | null };
export type WorkerPayment = { id?: string; date: string; month: string; kind: 'advance' | 'salary'; amount_paise: number; mode?: string; note?: string | null };

export type DayStatus = DayKind | 'off' | 'off_unpaid' | 'not_joined' | 'left' | 'future';
export type DayRow = { date: string; status: DayStatus; hours: number | null; note: string | null; paise: number };

export const DAY_LABEL: Record<DayStatus, string> = {
  present: k('Present'), absent: k('Absent'), half_day: k('Half day'), short: k('Left early / late'), overtime: k('Overtime'),
  paid_leave: k('Paid leave'), off: k('Weekly off (paid)'), off_unpaid: k('Weekly off (unpaid, absent that week)'), not_joined: k('Before joining'), left: k('After leaving'), future: k('Not yet'),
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

  const away = (date: string) => (w.left_on !== null && date > w.left_on) || (w.away ?? []).some((a) => date > a.left && date < a.back);
  const kindOn = (date: string): DayKind | 'off' | 'not_joined' | 'left' => {
    if (date < w.joined_on) return 'not_joined';
    if (away(date)) return 'left';
    const ex = byDate.get(date);
    if (ex && ex.kind !== 'present') return ex.kind;
    return w.weekly_off !== null && weekday(date) === w.weekly_off ? 'off' : 'present';
  };
  // Weekly off is unpaid when any working day since the month's 1st or the last weekly off was absent or away.
  const offPaid = (d: number) => {
    for (let e = d - 1; e >= 1; e--) {
      const k = kindOn(`${month}-${String(e).padStart(2, '0')}`);
      if (k === 'off') return true;
      if (k === 'absent' || k === 'left') return false;
    }
    return true;
  };

  let earned = 0;
  let full = 0;
  const count = { present: 0, absent: 0, half_day: 0, short_hours: 0, overtime_hours: 0, paid_leave: 0, off: 0, off_unpaid: 0 };
  const rows: DayRow[] = [];
  for (let d = 1; d <= dim; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const ex = byDate.get(date);
    const k0 = kindOn(date);
    if (k0 === 'not_joined' || k0 === 'left') { rows.push({ date, status: k0, hours: null, note: null, paise: 0 }); continue; }
    const kind: DayKind | 'off' | 'off_unpaid' = k0 === 'off' && !offPaid(d) ? 'off_unpaid' : k0;
    const v = kind === 'off_unpaid' ? 0 : value(kind, ex?.hours ?? null);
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
 * Each month's due (earned − paid against it), with money paid beyond a month's due moved to other months:
 * first to older unpaid months (oldest first: last month's salary paid this month), then to later months
 * (an extra advance comes off the next salary). What is left over stays on the last month as extra advance.
 * The total never changes. Values in paise, months oldest first.
 */
export function settleMonths(dues: number[]): number[] {
  const d = [...dues];
  const n = d.length;
  for (let i = 0; i < n; i++) {
    if (d[i] >= 0) continue;
    let credit = -d[i];
    d[i] = 0;
    for (const j of [...Array(n).keys()].filter((j) => j !== i).sort((a, b) => Number(a > i) - Number(b > i) || a - b)) {
      if (credit === 0) break;
      const take = Math.min(credit, Math.max(0, d[j]));
      d[j] -= take;
      credit -= take;
    }
    d[n - 1] -= credit;
  }
  return d;
}

const monthsFrom = (from: string, to: string) => { const out: string[] = []; for (let m = from; m <= to; m = nextMonth(m)) out.push(m); return out; };

/**
 * Money for one month.
 * advances / paid: what was paid against this month. toPay: what is still owed for this month after money paid
 * in other months is counted (see settleMonths); carried = that difference, shown so the sum is clear.
 * previous = earned − paid for all months before; allTime = previous + this month (used when he leaves).
 */
export function monthBalance(w: Worker, month: string, days: WorkerDay[], payments: WorkerPayment[], today: string) {
  const all = [w.joined_on.slice(0, 7), month, today.slice(0, 7), ...payments.map((p) => p.month)].sort();
  const months = monthsFrom(all[0], all.at(-1)!);
  const paidIn = (m: string) => payments.filter((p) => p.month === m).reduce((t, p) => t + Number(p.amount_paise), 0);
  const raw = months.map((m) => monthSheet(w, m, days.filter((d) => d.date.startsWith(m)), today).earned - paidIn(m));
  const settled = settleMonths(raw);
  const i = months.indexOf(month);

  const sheet = monthSheet(w, month, days.filter((d) => d.date.startsWith(month)), today);
  const mine = payments.filter((p) => p.month === month);
  const advances = mine.filter((p) => p.kind === 'advance').reduce((t, p) => t + Number(p.amount_paise), 0);
  const paid = mine.filter((p) => p.kind === 'salary').reduce((t, p) => t + Number(p.amount_paise), 0);
  const previous = raw.slice(0, i).reduce((t, v) => t + v, 0);
  return { sheet, previous, advances, paid, toPay: settled[i], carried: settled[i] - raw[i], allTime: previous + raw[i] };
}

/** What is still owed to a worker who left, across all months (positive = we owe him, negative = extra advance). */
export function settlement(w: Worker, days: WorkerDay[], payments: WorkerPayment[], today: string): number {
  const last = [w.left_on ?? today, ...payments.map((p) => `${p.month}-01`)].map((d) => d.slice(0, 7)).sort().at(-1)!;
  return monthBalance(w, last, days, payments, today).allTime;
}
