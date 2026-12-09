// All money is integer paise. Quantities may be fractional.

export type GstRate = 0 | 5 | 12 | 18 | 28;
export const GST_RATES: GstRate[] = [0, 5, 12, 18, 28];

export type LineIn = { qty: number; ratePaise: number; discountPct: number; gstRate: GstRate };
export type DocIn = {
  lines: LineIn[];
  freightPaise: number;
  packingPaise: number;
  billDiscountPaise: number;
  interState: boolean;
};
export type Tax = { cgst: number; sgst: number; igst: number };
export type LineOut = LineIn & Tax & { grossPaise: number; billDiscountPaise: number; taxablePaise: number };
export type DocOut = Tax & {
  lines: LineOut[];
  chargesTaxablePaise: number;
  chargesRate: number;
  chargesCgst: number;
  chargesSgst: number;
  chargesIgst: number;
  taxablePaise: number;
  roundOffPaise: number;
  totalPaise: number;
};

function tax(taxable: number, rate: number, interState: boolean): Tax {
  if (interState) return { cgst: 0, sgst: 0, igst: Math.round((taxable * rate) / 100) };
  const half = Math.round((taxable * rate) / 200);
  return { cgst: half, sgst: half, igst: 0 };
}

/** Split `amount` across `weights` in proportion; parts sum exactly. Ties go to the earliest index. */
function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  if (amount === 0 || total === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((s, p) => s + p, 0);
  const order = exact
    .map((e, i) => ({ i, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    parts[i] += 1;
    left -= 1;
  }
  return parts;
}

export function calcDocument(d: DocIn): DocOut {
  const afterLine = d.lines.map((l) => {
    const gross = Math.round(l.qty * l.ratePaise);
    return { gross, after: Math.round((gross * (100 - l.discountPct)) / 100) };
  });
  const goods = afterLine.reduce((s, a) => s + a.after, 0);
  if (d.billDiscountPaise > goods) throw new Error('Bill discount is more than the goods value');

  const shares = allocate(d.billDiscountPaise, afterLine.map((a) => a.after));
  const lines: LineOut[] = d.lines.map((l, i) => {
    const taxablePaise = afterLine[i].after - shares[i];
    return {
      ...l,
      grossPaise: afterLine[i].gross,
      billDiscountPaise: shares[i],
      taxablePaise,
      ...tax(taxablePaise, l.gstRate, d.interState),
    };
  });

  const chargesTaxablePaise = d.freightPaise + d.packingPaise;
  const chargesRate = d.lines.length ? Math.max(...d.lines.map((l) => l.gstRate)) : 0;
  const ct = tax(chargesTaxablePaise, chargesRate, d.interState);

  const sum = (k: keyof Tax) => lines.reduce((s, l) => s + l[k], 0) + ct[k];
  const cgst = sum('cgst');
  const sgst = sum('sgst');
  const igst = sum('igst');
  const taxablePaise = lines.reduce((s, l) => s + l.taxablePaise, 0) + chargesTaxablePaise;
  const pre = taxablePaise + cgst + sgst + igst;
  const totalPaise = Math.round(pre / 100) * 100;

  return {
    lines,
    chargesTaxablePaise,
    chargesRate,
    chargesCgst: ct.cgst,
    chargesSgst: ct.sgst,
    chargesIgst: ct.igst,
    taxablePaise,
    cgst,
    sgst,
    igst,
    roundOffPaise: totalPaise - pre,
    totalPaise,
  };
}

/** "1,250.50" -> 125050. Returns NaN for invalid input. */
export function rupeesToPaise(s: string): number {
  const clean = s.replace(/[,\s₹]/g, '');
  if (!/^-?\d+(\.\d{0,2})?$/.test(clean)) return NaN;
  const [whole, frac = ''] = clean.replace('-', '').split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return clean.startsWith('-') ? -paise : paise;
}

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 12345678 -> "1,23,456.78", 15600 -> "156" (no ".00" on whole rupees; no symbol, for PDFs) */
export function formatAmount(paise: number): string {
  const a = Math.abs(paise);
  const s = a % 100 === 0 ? inrWhole.format(a / 100) : inr.format(a / 100);
  return paise < 0 ? '-' + s : s;
}

/** 12345678 -> "₹1,23,456.78" */
export function formatINR(paise: number): string {
  return paise < 0 ? '-₹' + formatAmount(-paise) : '₹' + formatAmount(paise);
}

/** What the user typed in a money box, with Indian commas: "1500000" -> "15,00,000", "1234.5" -> "1,234.5". */
export function groupINR(typed: string): string {
  const clean = typed.replace(/[^\d.]/g, '');
  const dot = clean.indexOf('.');
  const whole = (dot < 0 ? clean : clean.slice(0, dot)).replace(/^0+(?=\d)/, '');
  const frac = dot < 0 ? null : clean.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (rest ? `${rest},${last3}` : last3) + (frac === null ? '' : `.${frac}`);
}

/** onChange for an uncontrolled money <input>: adds commas while typing and keeps the cursor in place. */
export function moneyTyping(e: { currentTarget: HTMLInputElement }) {
  const el = e.currentTarget;
  const after = el.value.length - (el.selectionStart ?? el.value.length);
  el.value = groupINR(el.value);
  const pos = Math.max(0, el.value.length - after);
  el.setSelectionRange(pos, pos);
}

/**
 * Rate (paise, before GST) for a line whose total with GST is `totalPaise`: take GST off, undo the discount,
 * divide by quantity. Null when it cannot be worked out (no quantity, 100% discount). Rounded to the paisa,
 * so the line total can then differ from the typed total by a few paise.
 */
export function rateFromTotal(totalPaise: number, qty: number, gstRate: number, discountPct: number): number | null {
  if (!(qty > 0) || !(discountPct < 100) || !(totalPaise >= 0)) return null;
  return Math.round(totalPaise / (1 + gstRate / 100) / (1 - discountPct / 100) / qty);
}
