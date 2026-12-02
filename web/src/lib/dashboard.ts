import { shiftMonth } from './month';

/** "2027-02-10", 4 -> ["2026-11", "2026-12", "2027-01", "2027-02"] */
export function lastMonths(today: string, n: number): string[] {
  const now = today.slice(0, 7);
  return Array.from({ length: n }, (_, i) => shiftMonth(now, i - (n - 1)));
}

/** Total per month, in the order of `months`. Rows outside them are ignored. */
export function sumByMonth(rows: { date: string; amount: number }[], months: string[]): number[] {
  const at = new Map(months.map((m, i) => [m, i]));
  const out = months.map(() => 0);
  for (const r of rows) {
    const i = at.get(r.date.slice(0, 7));
    if (i !== undefined) out[i] += r.amount;
  }
  return out;
}

/** Largest `n` entries, plus one "Others" entry for the rest (only when there is a rest). */
export function topWithOthers(rows: { label: string; value: number }[], n: number): { label: string; value: number }[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const rest = sorted.slice(n).reduce((s, r) => s + r.value, 0);
  return rest > 0 ? [...sorted.slice(0, n), { label: 'Others', value: rest }] : sorted.slice(0, n);
}

/** Donut arcs on a 100-unit circle (use pathLength=100). `gap` is left between segments. */
export function donutSegments(values: number[], gap = 1.2): { start: number; length: number; pct: number }[] {
  const total = values.reduce((s, v) => s + Math.max(v, 0), 0);
  if (total <= 0) return [];
  const shown = values.filter((v) => v > 0).length;
  let start = 0;
  return values.filter((v) => v > 0).map((v) => {
    const pct = Math.round((v / total) * 1000) / 10;
    const seg = { start: Math.round(start * 10) / 10, length: Math.max(0.5, Math.round((pct - (shown > 1 ? gap : 0)) * 10) / 10), pct };
    start += pct;
    return seg;
  });
}

/** Indian short money for chart labels: 12500000 paise -> "₹1.3L". */
export function shortINR(paise: number): string {
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? '-' : '';
  const fmt = (v: number, unit: string) => `${sign}₹${(Math.round(v * 10) / 10).toString()}${unit}`;
  if (r >= 1e7) return fmt(r / 1e7, 'Cr');
  if (r >= 1e5) return fmt(r / 1e5, 'L');
  if (r >= 1e3) return fmt(r / 1e3, 'K');
  return `${sign}₹${Math.round(r)}`;
}

/** A round axis maximum (1, 2, 2.5 or 5 x 10^n) at or above `max`. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= max) ?? 10) * p;
}
