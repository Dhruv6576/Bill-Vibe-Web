/** Indian financial year (1 April to 31 March) label, e.g. "2026-27". */
export function fyLabel(d: Date | string): string {
  const [y, m] = typeof d === 'string' ? d.split('-').map(Number) : [d.getFullYear(), d.getMonth() + 1];
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function formatDocNo(prefix: string, fy: string, seq: number): string {
  return `${prefix}/${fy}/${String(seq).padStart(4, '0')}`;
}

/** Today's date in India as YYYY-MM-DD (server clocks run in UTC). */
export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}
