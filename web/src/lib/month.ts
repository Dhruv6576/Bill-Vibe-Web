/** "2026-11" -> { from: "2026-11-01", to: "2026-12-01" } (to is exclusive). Invalid input falls back to the given default. */
export function monthRange(month: string): { from: string; to: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error('Choose a month');
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) throw new Error('Choose a month');
  const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  return { from: `${month}-01`, to: `${next}-01` };
}

/** A valid "YYYY-MM" from user input, or the fallback. */
export function safeMonth(input: string | undefined, fallback: string): string {
  return input && /^\d{4}-(0[1-9]|1[0-2])$/.test(input) ? input : fallback;
}

/** "2026-10" -> "2026-10-31" (last day of that month). */
export function monthEnd(month: string): string {
  const { to } = monthRange(month);
  const d = new Date(`${to}T00:00:00Z`);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** "2026-12" + 1 -> "2027-01". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** "2026-11" -> "November 2026". */
export function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "2026-12-02" -> "2 Dec 2026". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Clock time in India for a saved timestamp: "9:42 PM". */
export function formatTime(ts: string | null | undefined): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();
}

/** A shift time from the database ("19:00:00") as "7:00 PM". */
export function clockTime(hms: string | null | undefined): string {
  if (!hms) return '';
  const [h, mm] = hms.split(':').map(Number);
  return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Date and time in India for a saved timestamp: "3 Dec 2026, 9:42 PM". */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  const day = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  return `${day}, ${formatTime(ts)}`;
}
