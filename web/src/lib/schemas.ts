import { z } from 'zod';
import { GST_RATES, type GstRate, rupeesToPaise } from './gst';
import { GST_STATES, isValidGstin, stateFromGstin } from './states';

// Form inputs arrive as strings. Empty text is stored as null.
export const optText = z.string().trim().optional().transform((v) => v || null);

export const optGstin = z
  .string()
  .trim()
  .toUpperCase()
  .optional()
  .transform((v) => v || null)
  .refine((v) => v === null || isValidGstin(v), 'GSTIN is not valid');

export const stateCode = z.string().refine((c) => GST_STATES.some((s) => s.code === c), 'Choose a state');

/** Validate or throw an Error carrying the first problem in plain words. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? 'Please check the form');
  return r.data;
}

export const businessSchema = z.object({
  name: z.string().trim().min(1, 'Business name is required'),
  short_name: optText,
  tagline: optText,
  contact_person: optText,
  address: optText,
  city: optText,
  state_code: stateCode,
  pincode: optText,
  gstin: optGstin,
  pan: z.string().trim().toUpperCase().optional().transform((v) => v || null),
  phone: optText,
  email: optText,
  bank_name: optText,
  account_name: optText,
  account_number: optText,
  ifsc: z.string().trim().toUpperCase().optional().transform((v) => v || null),
  upi_id: optText,
  invoice_prefix: z.string().trim().regex(/^[A-Za-z0-9-]{1,10}$/, 'Invoice prefix: up to 10 letters or numbers'),
  terms: optText,
});
export type BusinessInput = z.output<typeof businessSchema>;

// ---------- money & quantity inputs ----------
/** Rupees text ("1,250.50", blank = 0) -> paise. */
export const rupees = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? rupeesToPaise(v) : 0))
  .refine((p) => Number.isFinite(p) && p >= 0, 'Enter an amount like 1250.50');

export const quantity = z.coerce.number({ error: 'Enter a number' }).refine((n) => n > 0, 'Quantity must be more than 0');

const gstRate = z.coerce.number().refine((n): n is GstRate => (GST_RATES as number[]).includes(n), 'Choose a GST rate');

export const uuid = z.uuid({ error: 'Missing id' });
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date');
const optIsoDate = z.string().optional().transform((v) => v || undefined).pipe(isoDate.optional());

// ---------- items & stock ----------
export const itemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required'),
  kind: z.enum(['component', 'product'], { error: 'Choose component or product' }),
  unit: z.string().trim().min(1, 'Unit is required'),
  hsn: optText,
  gst_rate: gstRate,
  sale_rate: rupees,
  purchase_rate: rupees,
  low_stock_qty: z.string().optional().transform((v) => (v?.trim() ? Number(v) : 0)).refine((n) => n >= 0, 'Low stock level must be 0 or more'),
}).transform(({ sale_rate, purchase_rate, ...rest }) => ({ ...rest, sale_rate_paise: sale_rate, purchase_rate_paise: purchase_rate }));

export const stockEntrySchema = z
  .object({
    id: uuid,
    item_id: uuid,
    date: isoDate,
    kind: z.enum(['opening', 'made', 'used', 'adjust']),
    qty: quantity,
    direction: z.enum(['in', 'out']).optional(),
    reason: optText,
  })
  .refine((e) => e.kind !== 'adjust' || e.reason, { message: 'Write a reason for the adjustment', path: ['reason'] })
  .transform(({ direction, qty, ...e }) => ({
    ...e,
    qty: e.kind === 'used' || (e.kind === 'adjust' && direction === 'out') ? -qty : qty,
  }));

// ---------- parties ----------
export const partySchema = z
  .object({
    name: z.string().trim().min(1, 'Party name is required'),
    /** Name other parties see on shared statements (party transfers). */
    nickname: optText,
    kind: z.enum(['customer', 'supplier', 'both']),
    gstin: optGstin,
    state_code: z.string().optional().default(''),
    phone: optText,
    address: optText,
    opening: rupees,
    opening_side: z.enum(['receive', 'pay']).default('receive'),
    /** Second shop (H&D). */
    opening_2: rupees,
    opening_2_side: z.enum(['receive', 'pay']).default('receive'),
    /** Blank: keep the saved date (new party: today). */
    opening_date: optIsoDate,
    opening_date_2: optIsoDate,
  })
  .transform(({ opening, opening_side, opening_2, opening_2_side, ...p }) => ({
    ...p,
    state_code: p.state_code || (p.gstin ? stateFromGstin(p.gstin) : ''),
    opening_balance_paise: opening_side === 'pay' ? -opening : opening,
    opening_balance_2_paise: opening_2_side === 'pay' ? -opening_2 : opening_2,
  }))
  .refine((p) => GST_STATES.some((s) => s.code === p.state_code), { message: 'Choose a state', path: ['state_code'] })
  .refine((p) => !p.gstin || stateFromGstin(p.gstin) === p.state_code, {
    error: (iss) => `GSTIN belongs to state ${stateFromGstin((iss.input as { gstin: string }).gstin)}; change the state or the GSTIN`,
    path: ['state_code'],
  });

// ---------- money in / out ----------
const amount = rupees.refine((p) => p > 0, 'Amount must be more than 0');
const mode = z.enum(['cash', 'bank', 'upi', 'cheque'], { error: 'Choose how it was paid' });
const optUuid = z.string().optional().transform((v) => v || null).pipe(z.uuid().nullable());
/** 1 = Shree Hari (GST), 2 = H&D SMPS (no GST). */
export const shopId = z.coerce.number().int().refine((n) => n === 1 || n === 2, 'Choose a shop').default(1);

export const paymentSchema = z
  .object({
    id: uuid,
    party_id: uuid,
    date: isoDate,
    direction: z.enum(['in', 'out']),
    mode,
    amount,
    reference: optText,
    note: optText,
    invoice_id: optUuid,
    purchase_id: optUuid,
  })
  .refine((p) => !(p.invoice_id && p.purchase_id), 'A payment can be against either an invoice or a purchase, not both')
  .transform(({ amount, ...p }) => ({ ...p, amount_paise: amount }));

/**
 * One payment, split between the two shops' books (amount_1 for shop 1, amount_2 for shop 2).
 * Gives one row per shop with money; the second row uses id2 so a retried save never doubles it.
 */
export const paymentSplitSchema = z
  .object({
    id: uuid, id2: uuid, party_id: uuid, date: isoDate, direction: z.enum(['in', 'out']), mode, reference: optText, note: optText,
    invoice_id: optUuid, purchase_id: optUuid, amount_1: rupees, amount_2: rupees,
  })
  .refine((p) => p.amount_1 + p.amount_2 > 0, 'Amount must be more than 0')
  .refine((p) => !(p.invoice_id && p.purchase_id), 'A payment can be against either an invoice or a purchase, not both')
  .transform(({ id, id2, amount_1, amount_2, ...p }) => ([[1, amount_1], [2, amount_2]] as const)
    .filter(([, a]) => a > 0)
    .map(([shop_id, amount_paise], i) => ({ ...p, id: i === 0 ? id : id2, shop_id, amount_paise })));

/** Party 1 pays Party 2 directly (for example a customer pays our supplier). */
export const transferSchema = z
  .object({ id: uuid, date: isoDate, from_party_id: z.uuid({ error: 'Choose who paid' }), to_party_id: z.uuid({ error: 'Choose who got the money' }), amount, reference: optText, note: optText, shop_id: shopId })
  .refine((t) => t.from_party_id !== t.to_party_id, { message: 'Choose two different parties', path: ['to_party_id'] })
  .transform(({ amount, ...t }) => ({ ...t, amount_paise: amount }));

export const expenseSchema = z
  .object({
    id: uuid,
    date: isoDate,
    category: z.string().trim().min(1, 'Category is required'),
    amount,
    mode,
    note: optText,
    shop_id: shopId,
  })
  .transform(({ amount, ...e }) => ({ ...e, amount_paise: amount }));

/** Money from a one-time customer who is not a party. */
export const cashSaleSchema = z
  .object({
    id: uuid, date: isoDate, amount, mode, note: optText, shop_id: shopId,
    /** Optional: what was sold, and how many. */
    item_id: z.string().optional().transform((v) => v || null).pipe(z.uuid().nullable()),
    qty: z.string().optional().transform((v) => (v?.trim() ? Number(v) : null)).refine((v) => v === null || (Number.isFinite(v) && v > 0), 'Quantity must be more than 0'),
  })
  .refine((c) => (c.item_id === null) === (c.qty === null), { message: 'Enter how many were sold', path: ['qty'] })
  .transform(({ amount, ...e }) => ({ ...e, amount_paise: amount }));

/** Customer brings back faulty items and gets good ones. Amount (can be 0) is credit to the party. */
export const replacementSchema = z
  .object({
    id: uuid, party_id: uuid, date: isoDate, shop_id: shopId, amount: rupees, note: optText,
    lines: z.string().transform((v, ctx) => { try { return JSON.parse(v) as unknown; } catch { ctx.addIssue({ code: 'custom', message: 'Add the items' }); return z.NEVER; } })
      .pipe(z.array(z.object({ item_id: z.uuid(), name: z.string().trim().min(1), unit: z.string().trim().min(1), qty: z.number().positive('Quantity must be more than 0'), rate_paise: z.number().int().min(0) })).min(1, 'Add at least one item')),
  })
  .transform(({ amount, ...r }) => ({ ...r, amount_paise: amount }));

// ---------- workers ----------
const clock = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Choose a time');

export const workerSchema = z
  .object({
    name: z.string().trim().min(1, 'Worker name is required'),
    phone: optText,
    salary: rupees.refine((p) => p > 0, 'Monthly salary must be more than 0'),
    start_time: clock,
    end_time: clock,
    weekly_off: z.string().optional().transform((v) => (v === '' || v === undefined || v === 'none' ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 6), 'Choose the weekly off'),
    joined_on: isoDate,
    left_on: z.string().optional().transform((v) => v || null).refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Choose a date'),
    note: optText,
  })
  .refine((w) => w.end_time > w.start_time, { message: 'Exit time must be after entry time', path: ['end_time'] })
  .refine((w) => !w.left_on || w.left_on >= w.joined_on, { message: 'Leaving date must be after joining', path: ['left_on'] })
  .transform(({ salary, ...w }) => ({ ...w, monthly_salary_paise: salary }));

export const workerDaySchema = z
  .object({
    worker_id: uuid,
    date: isoDate,
    kind: z.enum(['present', 'absent', 'half_day', 'short', 'overtime', 'paid_leave']),
    hours: z.union([z.string(), z.number()]).optional().transform((v) => (v === '' || v === undefined ? null : Number(v))),
    note: optText,
  })
  .transform((d) => ({ ...d, hours: d.kind === 'short' || d.kind === 'overtime' ? d.hours : null }))
  .refine((d) => !(d.kind === 'short' || d.kind === 'overtime') || (d.hours !== null && d.hours > 0 && d.hours <= 16), 'Enter hours (0.5 to 16)');

export const workerPaymentSchema = z
  .object({
    id: uuid,
    worker_id: uuid,
    date: isoDate,
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose the salary month'),
    kind: z.enum(['advance', 'salary']),
    amount,
    mode,
    note: optText,
    /** Which shop's money paid him (H&D unless chosen). */
    shop_id: z.coerce.number().int().refine((n) => n === 1 || n === 2, 'Choose a shop').default(2),
  })
  .transform(({ amount, ...p }) => ({ ...p, amount_paise: amount }));
