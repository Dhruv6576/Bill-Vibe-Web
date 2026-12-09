// Invoice / purchase input -> database payload. All money is recomputed here on the server;
// totals from the browser are never trusted.
import { z } from 'zod';
import { calcDocument, GST_RATES, type GstRate } from './gst';
import { parcelProblem } from './parcels';
import { isoDate, optText, quantity, rupees, stateCode } from './schemas';

const gstRate = z.coerce.number().refine((n): n is GstRate => (GST_RATES as number[]).includes(n), 'Choose a GST rate');

export const docLineSchema = z.object({
  item_id: z.uuid({ error: 'Choose an item on every line' }),
  description: z.string().trim().min(1, 'Item description is required'),
  hsn: optText,
  qty: quantity,
  unit: z.string().trim().min(1),
  rate: rupees,
  discount_pct: z.coerce.number().min(0, 'Discount must be 0–100%').max(100, 'Discount must be 0–100%'),
  gst_rate: gstRate,
  itc_eligible: z.boolean().optional(),
});

export const docInputSchema = z.object({
  id: z.uuid(),
  date: isoDate,
  party_id: z.uuid({ error: 'Choose a party' }),
  place_of_supply: stateCode,
  lines: z.array(docLineSchema).min(1, 'Add at least one item'),
  freight: rupees,
  packing: rupees,
  bill_discount: rupees,
  notes: optText,
  supplier_bill_no: optText,
  /** 1 = Shree Hari (GST), 2 = H&D SMPS (no GST). */
  shop_id: z.coerce.number().int().refine((n) => n === 1 || n === 2, 'Choose a shop').default(1),
  /** false = print the invoice without rates and amounts. */
  show_amounts: z.boolean().default(true),
  /** false = leave the bank details and UPI QR code off the invoice. */
  show_bank: z.boolean().default(true),
  /** Invoices only: the day the money should be in. Empty = no due date. */
  due_date: isoDate.nullish().or(z.literal('')).transform((v) => v || null),
  /** Invoices only: number typed by hand (9 -> SHE/2026-27/0009). Empty = next number. */
  seq: z.string().nullish().transform((v) => (v?.trim() ? Number(v) : null))
    .refine((n) => n === null || (Number.isInteger(n) && n >= 1 && n <= 999999), 'Invoice number must be a whole number like 9'),
  /** Purchases only: the day each parcel on the way should arrive, one per parcel. */
  arrivals: z.array(isoDate).max(50, 'At most 50 parcels').default([]),
  parcels: z.array(z.array(z.object({ line: z.number().int().min(1), qty: z.number().positive() }))).nullish().transform((v) => (v?.length ? v : null)),
}).refine((d) => !d.due_date || d.due_date >= d.date, { error: 'Payment due date cannot be before the bill date', path: ['due_date'] })
  .refine((d) => !d.parcels || !parcelProblem(d.lines.map((l) => l.qty), d.parcels), {
  error: (iss) => { const d = iss.input as DocInputRaw; return `Parcels: ${parcelProblem(d.lines.map((l) => Number(l.qty)), d.parcels!)}`; },
});
type DocInputRaw = { lines: { qty: unknown }[]; parcels: { line: number; qty: number }[][] };
export type DocInput = z.output<typeof docInputSchema>;

/** `noGst`: the shop has no GSTIN, so every line is billed at 0% whatever the item says. */
export function buildDocPayload(input: DocInput, businessStateCode: string, noGst = false) {
  if (noGst) input = { ...input, lines: input.lines.map((l) => ({ ...l, gst_rate: 0 })) };
  const interState = input.place_of_supply !== businessStateCode;
  const calc = calcDocument({
    lines: input.lines.map((l) => ({ qty: l.qty, ratePaise: l.rate, discountPct: l.discount_pct, gstRate: l.gst_rate as GstRate })),
    freightPaise: input.freight,
    packingPaise: input.packing,
    billDiscountPaise: input.bill_discount,
    interState,
  });

  const header = {
    date: input.date,
    party_id: input.party_id,
    place_of_supply: input.place_of_supply,
    inter_state: interState,
    supplier_bill_no: input.supplier_bill_no,
    freight_paise: input.freight,
    packing_paise: input.packing,
    bill_discount_paise: input.bill_discount,
    taxable_paise: calc.taxablePaise,
    cgst_paise: calc.cgst,
    sgst_paise: calc.sgst,
    igst_paise: calc.igst,
    round_off_paise: calc.roundOffPaise,
    total_paise: calc.totalPaise,
    notes: input.notes,
    shop_id: input.shop_id,
    show_amounts: input.show_amounts,
    show_bank: input.show_bank,
    parcels: input.parcels,
    due_date: input.due_date,
    seq: input.seq,
  };
  const lines = input.lines.map((l, i) => ({
    item_id: l.item_id,
    description: l.description,
    hsn: l.hsn,
    qty: l.qty,
    unit: l.unit,
    rate_paise: l.rate,
    discount_pct: l.discount_pct,
    gst_rate: l.gst_rate,
    taxable_paise: calc.lines[i].taxablePaise,
    cgst_paise: calc.lines[i].cgst,
    sgst_paise: calc.lines[i].sgst,
    igst_paise: calc.lines[i].igst,
    itc_eligible: l.itc_eligible ?? true,
  }));
  return { header, lines };
}

type Money = { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number };

/** Tax summary by GST rate for the invoice PDF. Freight/packing (taxed at the highest rate) join that rate's row. */
export function taxByRate(header: Money & { freight_paise: number; packing_paise: number }, lines: (Money & { gst_rate: number })[]) {
  const n = (v: number) => Number(v);
  const rows = new Map<number, { rate: number; taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const l of lines) {
    const r = rows.get(n(l.gst_rate)) ?? { rate: n(l.gst_rate), taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    r.taxable += n(l.taxable_paise);
    r.cgst += n(l.cgst_paise);
    r.sgst += n(l.sgst_paise);
    r.igst += n(l.igst_paise);
    rows.set(r.rate, r);
  }
  const sorted = [...rows.values()].sort((a, b) => a.rate - b.rate);
  const top = sorted.at(-1);
  if (top) {
    const lineSum = (k: 'cgst' | 'sgst' | 'igst' | 'taxable') => sorted.reduce((s, r) => s + r[k], 0);
    top.taxable += n(header.taxable_paise) - lineSum('taxable');
    top.cgst += n(header.cgst_paise) - lineSum('cgst');
    top.sgst += n(header.sgst_paise) - lineSum('sgst');
    top.igst += n(header.igst_paise) - lineSum('igst');
  }
  return sorted;
}
