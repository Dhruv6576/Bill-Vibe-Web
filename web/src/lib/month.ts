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
