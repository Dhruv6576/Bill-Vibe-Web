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
  expect(s.earned).toBe(1500000 - 50000 - 25000 - 15000 + 10000 - 50000); // absent on Mon 2 Nov: Sunday 8 Nov unpaid
  expect(s.rows.find((r) => r.date === '2026-11-08')).toMatchObject({ status: 'off_unpaid', paise: 0 });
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

test('advances and payments are counted against their month', () => {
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
  expect(dec.toPay).toBe(dec.sheet.earned - 100000);
  expect(dec.allTime).toBe(200000 + dec.sheet.earned - 100000);
});

test('settlement: a worker who left is owed until the last day, and a later payment settles it', () => {
  const gone = { ...w, left_on: '2026-11-10' }; // 10 days at ₹500
  expect(settlement(gone, [], [], '2026-12-06')).toBe(500000);
  const pays = [{ date: '2026-12-06', month: '2026-12', kind: 'salary' as const, amount_paise: 500000 }];
  expect(settlement(gone, [], pays, '2026-12-06')).toBe(0);
});

test('weekly off: paid only when no absence since the 1st or the last weekly off', () => {
  // December 2026: Tue 1st; Sundays 6, 13, 20, 27.
  const s = monthSheet(w, '2026-12', [{ date: '2026-12-10', kind: 'absent', hours: null }, { date: '2026-12-15', kind: 'half_day', hours: null }], '2026-12-31');
  const st = (d: string) => s.rows.find((r) => r.date === d)?.status;
  expect(st('2026-12-06')).toBe('off'); // 1-5 all present
  expect(st('2026-12-13')).toBe('off_unpaid'); // absent on 10th
  expect(st('2026-12-20')).toBe('off'); // half day still counts
});

test('came back: days away show Left and are unpaid, and that week loses its weekly off', () => {
  const back = { ...w, away: [{ left: '2026-12-06', back: '2026-12-15' }] };
  const s = monthSheet(back, '2026-12', [], '2026-12-31');
  const st = (d: string) => s.rows.find((r) => r.date === d)?.status;
  expect(st('2026-12-06')).toBe('off');
  expect(st('2026-12-07')).toBe('left');
  expect(st('2026-12-14')).toBe('left');
  expect(st('2026-12-15')).toBe('present');
  expect(st('2026-12-20')).toBe('off_unpaid'); // 14th was away, so the week from 14 to 19 was not complete
});

test('paying last month in this month: the money clears last month first, so neither month looks wrong', () => {
  // Real case: Ramesh joined 1 Nov, left 3 Dec. Nothing paid for November; in December an advance and the full settlement.
  const r = { ...w, left_on: '2026-12-03' };
  const decEarned = Math.round(3 * 1500000 / 31); // ₹1,451.61
  const pays = [
    { date: '2026-12-03', month: '2026-12', kind: 'advance' as const, amount_paise: 200000 },
    { date: '2026-12-06', month: '2026-12', kind: 'salary' as const, amount_paise: 1500000 + decEarned - 200000 },
  ];
  const nov = monthBalance(r, '2026-11', [], pays, '2026-12-28');
  const dec = monthBalance(r, '2026-12', [], pays, '2026-12-28');
  expect(nov).toMatchObject({ toPay: 0, carried: -1500000 }); // paid in December
  expect(dec).toMatchObject({ toPay: 0, carried: 1500000, advances: 200000, paid: 1445161 });
  expect(settlement(r, [], pays, '2026-12-28')).toBe(0);
});

test('extra advance in one month comes off the next month', () => {
  const pays = [{ date: '2026-11-20', month: '2026-11', kind: 'advance' as const, amount_paise: 1800000 }]; // ₹3,000 more than November
  const nov = monthBalance(w, '2026-11', [], pays, '2026-12-31');
  const dec = monthBalance(w, '2026-12', [], pays, '2026-12-31');
  expect(nov).toMatchObject({ toPay: 0, carried: 300000 });
  expect(dec).toMatchObject({ toPay: 1500000 - 300000, carried: -300000 });
});

test('advance bigger than everything earned stays as extra advance in the latest month', () => {
  const pays = [{ date: '2026-11-05', month: '2026-11', kind: 'advance' as const, amount_paise: 5000000 }];
  const nov = monthBalance(w, '2026-11', [], pays, '2026-12-10');
  const dec = monthBalance(w, '2026-12', [], pays, '2026-12-10');
  const decEarned = Math.round(10 * 1500000 / 31);
  expect(nov.toPay).toBe(0);
  expect(dec.toPay).toBe(1500000 + decEarned - 5000000);
  expect(nov.toPay + dec.toPay).toBe(dec.allTime); // nothing lost or counted twice
});

test('a payment counts for its own month first; the extra goes to the oldest unpaid month', () => {
  const pays = [{ date: '2027-01-02', month: '2027-01', kind: 'salary' as const, amount_paise: 2000000 }];
  const today = '2027-01-31';
  const [nov, dec, jan] = ['2026-11', '2026-12', '2027-01'].map((m) => monthBalance(w, m, [], pays, today));
  expect(jan.toPay).toBe(0); // ₹15,000 of the ₹20,000 is January's own salary
  expect(nov.toPay).toBe(1500000 - 500000); // the extra ₹5,000 goes to November, the oldest
  expect(dec.toPay).toBe(1500000);
  expect(nov.toPay + dec.toPay + jan.toPay).toBe(1500000 * 3 - 2000000);
});
