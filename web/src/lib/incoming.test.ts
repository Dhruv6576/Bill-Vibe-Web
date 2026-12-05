import { expect, test } from 'vitest';
import { addDays, daysBetween, dueWords, liveParcels } from './incoming';

test('adds days across month and year ends', () => {
  expect(addDays('2026-12-05', 3)).toBe('2026-12-08');
  expect(addDays('2026-12-30', 5)).toBe('2027-01-04');
  expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  expect(daysBetween('2026-12-05', '2027-01-04')).toBe(30);
});

test('says when a parcel is due', () => {
  expect(dueWords('2026-12-05', '2026-12-05')).toEqual({ text: 'Today', n: 0, late: false });
  expect(dueWords('2026-12-05', '2026-12-06')).toEqual({ text: 'Tomorrow', n: 1, late: false });
  expect(dueWords('2026-12-05', '2026-12-09')).toEqual({ text: 'In {n} days', n: 4, late: false });
  expect(dueWords('2026-12-05', '2026-12-04')).toEqual({ text: '1 day late', n: 1, late: true });
  expect(dueWords('2026-12-05', '2026-12-02')).toEqual({ text: '{n} days late', n: 3, late: true });
});

test('keeps live parcels in order', () => {
  const p = (position: number, deleted_at: string | null = null) => ({ id: String(position), position, expected_date: '2026-12-05', arrived_on: null, deleted_at });
  expect(liveParcels([p(2), p(3, 'x'), p(1)]).map((x) => x.position)).toEqual([1, 2]);
});
