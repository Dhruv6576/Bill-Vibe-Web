import { expect, test } from 'vitest';
import { monthBalance, monthSheet, settlement, type Worker } from './salary';

// ₹15,000 a month, 9 am to 7 pm (10 hours), Sunday off. November 2026 has 30 days: ₹500 a day, ₹50 an hour.
const w: Worker = {
  id: 'w', name: 'Ramesh', phone: null, monthly_salary_paise: 1500000, start_time: '09:00:00', end_time: '19:00:00',
  weekly_off: 0, joined_on: '2026-11-01', left_on: null, note: null,
};

test('a full month with no exceptions earns the full salary, Sundays paid', () => {
  const s = monthSheet(w, '2026-11', [], '2026-12-15');
  expect(s.dayRate).toBe(50000);
  expect(s.hourRate).toBe(5000);
  expect(s.earned).toBe(1500000);
  expect(s.count.off).toBe(5); // 1, 8, 15, 22, 29 Nov are Sundays
  expect(s.rows[0].status).toBe('off');
});

test('absent, half day, left early and overtime change the pay', () => {
  const s = monthSheet(w, '2026-11', [
    { date: '2026-11-02', kind: 'absent', hours: null },
    { date: '2026-11-03', kind: 'half_day', hours: null },
    { date: '2026-11-04', kind: 'short', hours: 3 },
    { date: '2026-11-05', kind: 'overtime', hours: 2 },
    { date: '2026-11-06', kind: 'paid_leave', hours: null },
    { date: '2026-11-07', kind: 'present', hours: null }, // reset to normal
  ], '2026-12-15');
  expect(s.earned).toBe(1500000 - 50000 - 25000 - 15000 + 10000);
  expect(s.rows.find((r) => r.date === '2026-11-04')).toMatchObject({ status: 'short', paise: 35000 });
  expect(s.count).toMatchObject({ absent: 1, half_day: 1, short_hours: 3, overtime_hours: 2, paid_leave: 1 });
});

test('part month: before joining earns nothing; days not yet come are only in the full-month figure', () => {
  const late = { ...w, joined_on: '2026-11-16' };
  const s = monthSheet(late, '2026-11', [], '2026-11-20');
  expect(s.rows[0].status).toBe('not_joined');
  expect(s.earned).toBe(5 * 50000); // 16 to 20 Nov
  expect(s.full).toBe(15 * 50000); // 16 to 30 Nov
});

test('advances and payments; extra advance carries into the next month', () => {
  const pays = [
    { date: '2026-11-10', month: '2026-11', kind: 'advance' as const, amount_paise: 300000 },
    { date: '2026-11-30', month: '2026-11', kind: 'salary' as const, amount_paise: 1000000 },
    { date: '2026-12-02', month: '2026-12', kind: 'advance' as const, amount_paise: 100000 },
  ];
  const nov = monthBalance(w, '2026-11', [], pays, '2026-12-03');
  expect(nov).toMatchObject({ previous: 0, advances: 300000, paid: 1000000, toPay: 200000 });
  const dec = monthBalance(w, '2026-12', [], pays, '2026-12-03');
  expect(dec.previous).toBe(200000);
  expect(dec.sheet.earned).toBe(Math.round(3 * 1500000 / 31));
  expect(dec.toPay).toBe(200000 + dec.sheet.earned - 100000);
});

test('settlement: a worker who left is owed until the last day, and a later payment settles it', () => {
  const gone = { ...w, left_on: '2026-11-10' }; // 10 days at ₹500
  expect(settlement(gone, [], [], '2026-12-06')).toBe(500000);
  const pays = [{ date: '2026-12-06', month: '2026-12', kind: 'salary' as const, amount_paise: 500000 }];
  expect(settlement(gone, [], pays, '2026-12-06')).toBe(0);
});
