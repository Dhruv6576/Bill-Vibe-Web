/** One row of the party_ledger view (amounts in paise). */
export type LedgerLite = {
  kind: string; source_id: string | null; date: string; created_at: string; debit_paise: number; credit_paise: number;
  /** Each shop keeps its own book: payments to one shop never settle the other shop's bills. */
  shop_id?: number;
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

/** Same, for many parties at once, each party's book in each shop on its own. */
export function allocateAll(rows: (LedgerLite & { party_id: string })[]): Map<string, InvoiceStatus> {
  const byParty = new Map<string, LedgerLite[]>();
  for (const r of rows) {
    const k = `${r.party_id}:${r.shop_id ?? 1}`;
    byParty.set(k, [...(byParty.get(k) ?? []), r]);
  }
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

export type ShopDue = { shop: number; due: number; oldest: string | null };

/**
 * Split one payment between the shops: the shop with the oldest unpaid bill is paid first, up to what it is owed;
 * any extra (an advance) goes to the shop paid first, else shop 1.
 */
export function autoSplit(total: number, dues: ShopDue[]): Record<number, number> {
  const out: Record<number, number> = Object.fromEntries(dues.map((d) => [d.shop, 0]));
  const order = dues.filter((d) => d.due > 0).sort((a, b) => (a.oldest ?? '9999').localeCompare(b.oldest ?? '9999') || a.shop - b.shop);
  let left = Math.max(0, total);
  for (const d of order) {
    const take = Math.min(left, d.due);
    out[d.shop] += take;
    left -= take;
  }
  if (left > 0) out[order[0]?.shop ?? 1] = (out[order[0]?.shop ?? 1] ?? 0) + left;
  return out;
}

/** Per party and shop: the date of the oldest bill not fully paid. Key "partyId:shopId". */
export function oldestUnpaid(rows: (LedgerLite & { party_id: string })[]): Map<string, string> {
  const status = allocateAll(rows);
  const out = new Map<string, string>();
  for (const r of rows) {
    if (r.kind !== 'invoice' || !r.source_id || !(status.get(r.source_id)?.due ?? 0)) continue;
    const k = `${r.party_id}:${r.shop_id ?? 1}`;
    const cur = out.get(k);
    if (!cur || r.date < cur) out.set(k, r.date);
  }
  return out;
}

export type Overdue = { id: string; party_id: string; doc_no: string; due_date: string; due: number; days: number };

/** Bills past their payment due date with money still unpaid, longest late first. */
export function overdueBills(
  bills: { id: string; party_id: string; doc_no: string; due_date: string | null }[],
  alloc: Map<string, InvoiceStatus>, today: string,
): Overdue[] {
  const out: Overdue[] = [];
  for (const b of bills) {
    const due = alloc.get(b.id)?.due ?? 0;
    if (!b.due_date || b.due_date >= today || due <= 0) continue;
    out.push({ id: b.id, party_id: b.party_id, doc_no: b.doc_no, due_date: b.due_date, due, days: Math.round((Date.parse(today) - Date.parse(b.due_date)) / 86_400_000) });
  }
  return out.sort((a, b) => b.days - a.days || b.due - a.due);
}
