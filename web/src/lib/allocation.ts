/** One row of the party_ledger view (amounts in paise). */
export type LedgerLite = {
  kind: string; source_id: string | null; date: string; created_at: string; debit_paise: number; credit_paise: number;
};
export type InvoiceStatus = { paid: number; due: number; status: 'paid' | 'partial' | 'unpaid' };

/**
 * Paid / partial / unpaid for each invoice of one party.
 * Everything the party has paid or is owed by us (credits) first clears other debits
 * (opening balance, money we paid them), then settles invoices oldest first.
 */
export function allocateParty(rows: LedgerLite[]): Map<string, InvoiceStatus> {
  const n = (v: number) => Number(v);
  const credits = rows.reduce((s, r) => s + n(r.credit_paise), 0);
  const otherDebits = rows.filter((r) => r.kind !== 'invoice').reduce((s, r) => s + n(r.debit_paise), 0);
  let pool = Math.max(0, credits - otherDebits);
  const invoices = rows.filter((r) => r.kind === 'invoice' && r.source_id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));
  const out = new Map<string, InvoiceStatus>();
  for (const r of invoices) {
    const total = n(r.debit_paise);
    const paid = Math.min(total, pool);
    pool -= paid;
    out.set(r.source_id!, { paid, due: total - paid, status: paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid' });
  }
  return out;
}

/** Same, for many parties at once. */
export function allocateAll(rows: (LedgerLite & { party_id: string })[]): Map<string, InvoiceStatus> {
  const byParty = new Map<string, LedgerLite[]>();
  for (const r of rows) byParty.set(r.party_id, [...(byParty.get(r.party_id) ?? []), r]);
  const out = new Map<string, InvoiceStatus>();
  for (const list of byParty.values()) for (const [k, v] of allocateParty(list)) out.set(k, v);
  return out;
}

/** Per party: how many invoices are not fully paid, and the date of the oldest one. */
export function unpaidByParty(rows: (LedgerLite & { party_id: string })[]): Map<string, { bills: number; oldest: string }> {
  const status = allocateAll(rows);
  const out = new Map<string, { bills: number; oldest: string }>();
  for (const r of rows) {
    if (r.kind !== 'invoice' || !r.source_id || !(status.get(r.source_id)?.due ?? 0)) continue;
    const cur = out.get(r.party_id);
    out.set(r.party_id, { bills: (cur?.bills ?? 0) + 1, oldest: cur && cur.oldest < r.date ? cur.oldest : r.date });
  }
  return out;
}
