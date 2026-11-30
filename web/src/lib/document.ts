// Invoice / purchase input -> database payload. All money is recomputed here on the server;
// totals from the browser are never trusted.
import { z } from 'zod';
import { calcDocument, GST_RATES, type GstRate } from './gst';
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
});
export type DocInput = z.output<typeof docInputSchema>;

export function buildDocPayload(input: DocInput, businessStateCode: string) {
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
