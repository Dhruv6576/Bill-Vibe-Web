import { describe, expect, it } from 'vitest';
import { donutSegments, lastMonths, niceMax, shortINR, sumByMonth, topWithOthers } from './dashboard';

describe('dashboard helpers', () => {
  it('lists the last n months ending with the current one, across a year end', () => {
    expect(lastMonths('2027-02-10', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('sums amounts into month buckets and ignores rows outside them', () => {
    const rows = [
      { date: '2026-11-03', amount: 100 }, { date: '2026-11-30', amount: 50 },
      { date: '2026-12-01', amount: 7 }, { date: '2026-08-01', amount: 999 },
    ];
    expect(sumByMonth(rows, ['2026-11', '2026-12'])).toEqual([150, 7]);
  });

  it('keeps the top n and folds the rest into Others', () => {
    const rows = [{ label: 'A', value: 5 }, { label: 'B', value: 9 }, { label: 'C', value: 1 }, { label: 'D', value: 2 }];
    expect(topWithOthers(rows, 2)).toEqual([{ label: 'B', value: 9 }, { label: 'A', value: 5 }, { label: 'Others', value: 3 }]);
    expect(topWithOthers(rows.slice(0, 2), 2)).toEqual([{ label: 'B', value: 9 }, { label: 'A', value: 5 }]);
  });

  it('turns values into donut segments that add up to 100 with a small gap', () => {
    const segs = donutSegments([30, 10], 1);
    expect(segs[0]).toEqual({ start: 0, length: 74, pct: 75 });
    expect(segs[1]).toEqual({ start: 75, length: 24, pct: 25 });
    expect(donutSegments([0, 0])).toEqual([]);
    expect(donutSegments([5], 1)).toEqual([{ start: 0, length: 100, pct: 100 }]);
  });

  it('formats short Indian money for charts', () => {
    expect(shortINR(0)).toBe('₹0');
    expect(shortINR(45000)).toBe('₹450');
    expect(shortINR(1250000)).toBe('₹12.5K');
    expect(shortINR(12500000)).toBe('₹1.3L');
    expect(shortINR(250000000)).toBe('₹25L');
    expect(shortINR(1500000000)).toBe('₹1.5Cr');
    expect(shortINR(-1250000)).toBe('-₹12.5K');
  });

  it('rounds an axis maximum up to a nice number', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(180)).toBe(200);
    expect(niceMax(2300)).toBe(2500);
    expect(niceMax(4100)).toBe(5000);
  });
});
