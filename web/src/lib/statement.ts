import { withRunningBalance } from './register';

export type StatementInput = { date: string; created_at: string; debit_paise: number; credit_paise: number };

/** Ledger rows for a date range: opening as of `from`, rows in range with running balance, closing. */
export function statementFor<R extends StatementInput>(rows: R[], partyOpening: number, from: string, to: string) {
  const net = (r: R) => Number(r.debit_paise) - Number(r.credit_paise);
  const opening = rows.filter((r) => r.date < from).reduce((s, r) => s + net(r), partyOpening);
  const inRange = withRunningBalance(rows.filter((r) => r.date >= from && r.date <= to).map((r) => ({ ...r, qty: net(r) })), opening);
  return { opening, rows: inRange, closing: inRange.at(-1)?.balance ?? opening };
}
