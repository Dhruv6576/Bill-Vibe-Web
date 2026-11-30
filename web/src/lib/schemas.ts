import { z } from 'zod';
import { GST_STATES, isValidGstin } from './states';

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
