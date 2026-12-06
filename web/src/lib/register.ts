const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Sort by date, then entry time, and add a running balance (like the paper stock register / ledger). */
export function withRunningBalance<R extends { date: string; qty: number; created_at: string }>(
  rows: R[],
  opening = 0,
): (R & { balance: number })[] {
  let balance = opening;
  return [...rows]
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
    .map((r) => ({ ...r, balance: (balance = round3(balance + r.qty)) }));
}

/** A party's opening balance for one shop's book (1 = Shree Hari, 2 = H&D), or both together when no shop is chosen. */
export function openingFor(party: { opening_balance_paise: number; opening_balance_2_paise?: number }, shop?: number | null): number {
  const one = Number(party.opening_balance_paise ?? 0);
  const two = Number(party.opening_balance_2_paise ?? 0);
  return shop === 1 ? one : shop === 2 ? two : one + two;
}
