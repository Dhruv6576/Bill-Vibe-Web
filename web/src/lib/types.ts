// Row shapes read from the database (hand-written; regenerate from Supabase later if wanted).
import type { GstRate } from './gst';

export type Business = {
  id: number; short_name: string | null; gst_registered: boolean;
  name: string; tagline: string | null; contact_person: string | null; address: string | null; city: string | null; state_code: string; pincode: string | null;
  gstin: string | null; pan: string | null; phone: string | null; email: string | null;
  bank_name: string | null; account_name: string | null; account_number: string | null; ifsc: string | null;
  upi_id: string | null; logo_path: string | null; signature_path: string | null;
  invoice_prefix: string; terms: string | null; locked_until: string | null;
};

export type Party = {
  id: string; name: string; nickname?: string | null; kind: 'customer' | 'supplier' | 'both'; gstin: string | null; state_code: string;
  phone: string | null; address: string | null; opening_balance_paise: number;
  /** H&D (shop 2) opening balance; opening_balance_paise is Shree Hari's (shop 1). */
  opening_balance_2_paise?: number; deleted_at: string | null;
  /** Date of each shop's opening balance (yyyy-mm-dd). */
  opening_date?: string; opening_date_2?: string;
  /** Filled by withBalances(): what they owe us (positive) or we owe them (negative), both shops. */
  balance_paise?: number;
};

export type Item = {
  id: string; name: string; kind: 'component' | 'product'; unit: string; hsn: string | null; gst_rate: GstRate;
  sale_rate_paise: number; purchase_rate_paise: number; low_stock_qty: number; deleted_at: string | null;
};

export type Movement = {
  id: string; item_id: string; date: string; qty: number; kind: 'opening' | 'purchase' | 'sale' | 'made' | 'used' | 'adjust';
  source_kind: 'invoice' | 'purchase' | 'manual'; source_id: string | null; reason: string | null; voided: boolean; created_at: string;
};
