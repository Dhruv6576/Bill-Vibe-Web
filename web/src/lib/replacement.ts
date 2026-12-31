// Replacement analysis: what customers brought back, compared with what was sold to them.
// Ratio = pieces replaced ÷ pieces sold (same party, same item, same period). Null when nothing was sold.

/** rate_paise = money given per piece. Missing on replacements saved before prices were added. */
export type RepLine = { item_id: string; name: string; unit: string; qty: number; rate_paise?: number };
export const lineTotal = (l: { qty: number; rate_paise?: number }) => Math.round(l.qty * (l.rate_paise ?? 0));
/** Rate on the party's last bill after the line discount, before GST. */
export const netRate = (r: { rate_paise: number; discount_pct: number }) => Math.round((r.rate_paise * (100 - r.discount_pct)) / 100);
export type Rep = { id: string; date: string; party_id: string; party: string; amount_paise: number; lines: RepLine[] };
export type Sold = { party_id: string; item_id: string | null; qty: number };

type Tally = { qty: number; amount: number; count: number; sold: number };
const ratio = (t: { qty: number; sold: number }) => (t.sold > 0 ? t.qty / t.sold : null);

export function analyse(reps: Rep[], sold: Sold[]) {
  const soldBy = new Map<string, number>(); // "party:item", "party:", ":item"
  const add = (m: Map<string, number>, key: string, n: number) => m.set(key, (m.get(key) ?? 0) + n);
  for (const s of sold) {
    if (!s.item_id) continue;
    add(soldBy, `${s.party_id}:${s.item_id}`, s.qty);
    add(soldBy, `${s.party_id}:`, s.qty);
    add(soldBy, `:${s.item_id}`, s.qty);
  }
  const items = new Map<string, Tally & { name: string; unit: string }>();
  const parties = new Map<string, Tally & { name: string }>();
  const pairs = new Map<string, { party_id: string; party: string; item_id: string; item: string; unit: string; qty: number }>();
  const months = new Map<string, { qty: number; amount: number }>();
  let qty = 0, amount = 0;
  for (const r of reps) {
    const rq = r.lines.reduce((s, l) => s + l.qty, 0);
    qty += rq; amount += r.amount_paise;
    const p = parties.get(r.party_id) ?? { name: r.party, qty: 0, amount: 0, count: 0, sold: soldBy.get(`${r.party_id}:`) ?? 0 };
    p.qty += rq; p.amount += r.amount_paise; p.count += 1;
    parties.set(r.party_id, p);
    const m = months.get(r.date.slice(0, 7)) ?? { qty: 0, amount: 0 };
    m.qty += rq; m.amount += r.amount_paise;
    months.set(r.date.slice(0, 7), m);
    // A replacement's money is shared over its lines by price (by pieces when a line has no price), so item totals add up to the whole.
    const priced = r.lines.every((l) => lineTotal(l) > 0);
    const weight = (l: RepLine) => (priced ? lineTotal(l) : l.qty);
    const all = r.lines.reduce((s, l) => s + weight(l), 0);
    for (const l of r.lines) {
      const it = items.get(l.item_id) ?? { name: l.name, unit: l.unit, qty: 0, amount: 0, count: 0, sold: soldBy.get(`:${l.item_id}`) ?? 0 };
      it.qty += l.qty; it.count += 1; it.amount += all ? Math.round((r.amount_paise * weight(l)) / all) : 0;
      items.set(l.item_id, it);
      const key = `${r.party_id}:${l.item_id}`;
      const pr = pairs.get(key) ?? { party_id: r.party_id, party: r.party, item_id: l.item_id, item: l.name, unit: l.unit, qty: 0 };
      pr.qty += l.qty;
      pairs.set(key, pr);
    }
  }
  const soldQty = sold.reduce((s, x) => s + (x.item_id ? x.qty : 0), 0);
  const byQty = <T extends { qty: number }>(a: T, b: T) => b.qty - a.qty;
  return {
    count: reps.length, qty, amount, soldQty, ratio: ratio({ qty, sold: soldQty }),
    byItem: [...items].map(([item_id, t]) => ({ item_id, ...t, ratio: ratio(t) })).sort(byQty),
    byParty: [...parties].map(([party_id, t]) => ({ party_id, ...t, ratio: ratio(t) })).sort(byQty),
    pairs: [...pairs.values()].map((p) => {
      const s = soldBy.get(`${p.party_id}:${p.item_id}`) ?? 0;
      return { ...p, sold: s, ratio: ratio({ qty: p.qty, sold: s }) };
    }).sort((a, b) => (b.ratio ?? Infinity) - (a.ratio ?? Infinity) || b.qty - a.qty),
    byMonth: months,
  };
}
