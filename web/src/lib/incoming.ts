// Parcels on the way from suppliers: day arithmetic on plain "YYYY-MM-DD" dates (India calendar days).
import { k } from './i18n';

export type Incoming = { id: string; position: number; expected_date: string; arrived_on: string | null; deleted_at?: string | null };

const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;

/** "2026-12-05" + 3 -> "2026-12-08". */
export function addDays(iso: string, n: number): string {
  return new Date((day(iso) + Math.trunc(n)) * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round(day(to) - day(from));

/** When a parcel is due, as a screen text with {n}: "Today", "Tomorrow", "In {n} days", "{n} days late". */
export function dueWords(today: string, expected: string): { text: string; n: number; late: boolean } {
  const d = daysBetween(today, expected);
  if (d === 0) return { text: k('Today'), n: 0, late: false };
  if (d === 1) return { text: k('Tomorrow'), n: 1, late: false };
  if (d > 1) return { text: k('In {n} days'), n: d, late: false };
  return { text: d === -1 ? k('1 day late') : k('{n} days late'), n: -d, late: true };
}

/** Live parcels of one purchase, in order (hidden ones left out). */
export const liveParcels = (rows: Incoming[] | undefined) =>
  (rows ?? []).filter((p) => !p.deleted_at).sort((a, b) => a.position - b.position);
