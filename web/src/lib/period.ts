import { fyLabel } from '@/lib/fy';
import { k } from '@/lib/i18n';
import { monthEnd, shiftMonth } from '@/lib/month';

/** Periods for reports and statements. Dates are inclusive. Quarters follow the Indian FY (Apr-Jun, Jul-Sep, Oct-Dec, Jan-Mar). */
export const PERIODS = ['month', 'last-month', 'quarter', 'last-quarter', 'fy', 'last-fy', 'all', 'custom'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABEL: Record<Period, string> = {
  month: k('This month'), 'last-month': k('Last month'), quarter: k('This quarter'), 'last-quarter': k('Last quarter'),
  fy: k('This year (FY)'), 'last-fy': k('Last year (FY)'), all: k('All time'), custom: k('Custom dates'),
};
export const ALL_FROM = '2000-01-01';
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function periodRange(p: Period, today: string, custom: { from?: string; to?: string } = {}): { from: string; to: string } {
  const month = today.slice(0, 7);
  const fyStart = `${fyLabel(today).slice(0, 4)}-04`;
  const q = shiftMonth(month, -((Number(month.slice(5)) - 1) % 3)); // first month of this quarter
  switch (p) {
    case 'month': return { from: `${month}-01`, to: today };
    case 'last-month': return { from: `${shiftMonth(month, -1)}-01`, to: monthEnd(shiftMonth(month, -1)) };
    case 'quarter': return { from: `${q}-01`, to: today };
    case 'last-quarter': return { from: `${shiftMonth(q, -3)}-01`, to: monthEnd(shiftMonth(q, -1)) };
    case 'fy': return { from: `${fyStart}-01`, to: today };
    case 'last-fy': return { from: `${shiftMonth(fyStart, -12)}-01`, to: monthEnd(shiftMonth(fyStart, -1)) };
    case 'all': return { from: ALL_FROM, to: today };
    case 'custom': {
      const from = isDate(custom.from) ? custom.from! : `${fyStart}-01`;
      const to = isDate(custom.to) ? custom.to! : today;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

export const safePeriod = (s: string | undefined, fallback: Period): Period => (PERIODS as readonly string[]).includes(s ?? '') ? (s as Period) : fallback;
