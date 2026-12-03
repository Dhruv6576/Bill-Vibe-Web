// Packing: how many pieces of each invoice line go in each parcel.
// Stored on the invoice as [[{ line, qty }, ...], ...]; `line` is the 1-based line position.

export type ParcelEntry = { line: number; qty: number };
export type Parcels = ParcelEntry[][];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Spread every line over `count` parcels as evenly as whole pieces allow (100 in 3 = 34, 33, 33). */
export function splitEvenly(qtys: number[], count: number): Parcels {
  const n = Math.max(1, Math.floor(count));
  const out: Parcels = Array.from({ length: n }, () => []);
  qtys.forEach((q, i) => {
    const whole = Math.floor(q);
    const base = Math.floor(whole / n);
    const extra = whole - base * n;
    for (let p = 0; p < n; p++) {
      const qty = round3(base + (p < extra ? 1 : 0) + (p === 0 ? q - whole : 0));
      if (qty > 0) out[p].push({ line: i + 1, qty });
    }
  });
  return out;
}

/** Quantity of one line in one parcel (0 when not packed there). */
export const qtyIn = (parcel: ParcelEntry[] | undefined, line: number) => parcel?.find((e) => e.line === line)?.qty ?? 0;

/** Set one cell; keeps the parcel free of zero entries. */
export function setQty(parcels: Parcels, parcel: number, line: number, qty: number): Parcels {
  return parcels.map((p, i) => (i !== parcel ? p
    : [...p.filter((e) => e.line !== line), ...(qty > 0 ? [{ line, qty: round3(qty) }] : [])].sort((a, b) => a.line - b.line)));
}

/** First mismatch in plain words, or null when every line is fully packed and no parcel is empty. */
export function parcelProblem(qtys: number[], parcels: Parcels): string | null {
  for (let i = 0; i < qtys.length; i++) {
    const packed = round3(parcels.reduce((s, p) => s + qtyIn(p, i + 1), 0));
    if (packed !== round3(qtys[i])) return `Item ${i + 1}: parcels hold ${packed} of ${round3(qtys[i])}`;
  }
  if (parcels.some((p) => p.every((e) => e.line > qtys.length))) return 'A parcel is empty';
  return null;
}

/**
 * Typing in any parcel but the last: the last parcel takes what is left of the line, so the line always adds up.
 * The last parcel cannot go below 0; if the others already hold too much, the mismatch shows.
 */
export function setQtyAuto(parcels: Parcels, parcel: number, line: number, qty: number, lineQty: number): Parcels {
  const last = parcels.length - 1;
  const next = setQty(parcels, parcel, line, qty);
  if (parcel === last) return next;
  const others = next.slice(0, last).reduce((s, p) => s + qtyIn(p, line), 0);
  return setQty(next, last, line, Math.max(0, round3(lineQty - others)));
}
