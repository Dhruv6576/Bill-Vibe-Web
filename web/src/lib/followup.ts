// Who to chase: parties who owe money and have not paid anything for a while.
import type { LedgerLite } from './allocation';

export type FollowUp = { party_id: string; due: number; days: number; since: string; paidBefore: boolean };

const DAY = 86_400_000;

/**
 * Parties with money due and no payment received in the last `minDays` days, longest silence first.
 * The clock starts at their last payment, or at their oldest bill if they never paid.
 * `dues`: what each party owes (positive), already summed over the shops.
 */
export function followUps(rows: (LedgerLite & { party_id: string })[], dues: Map<string, number>, today: string, minDays = 15): FollowUp[] {
  const lastPaid = new Map<string, string>();
  const firstBill = new Map<string, string>();
  for (const r of rows) {
    if (r.kind === 'payment_in' && (lastPaid.get(r.party_id) ?? '') < r.date) lastPaid.set(r.party_id, r.date);
    if ((r.kind === 'invoice' || r.kind === 'opening') && Number(r.debit_paise) > 0 && r.date < (firstBill.get(r.party_id) ?? '9999')) firstBill.set(r.party_id, r.date);
  }
  const now = Date.parse(today);
  const out: FollowUp[] = [];
  for (const [party_id, due] of dues) {
    if (due <= 0) continue;
    const since = lastPaid.get(party_id) ?? firstBill.get(party_id);
    if (!since) continue;
    const days = Math.floor((now - Date.parse(since)) / DAY);
    if (days >= minDays) out.push({ party_id, due, days, since, paidBefore: lastPaid.has(party_id) });
  }
  return out.sort((a, b) => b.days - a.days || b.due - a.due);
}
