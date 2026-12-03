import type { DocRow } from '@/lib/queries';
import type { Business } from '@/lib/types';

// Sample data for PDF render tests.
export const business: Business = {
  id: 1, short_name: 'Test', gst_registered: true,
  name: 'Test Electronics', tagline: 'All Type SMPS Manufacturer', contact_person: 'Owner Name', address: 'Plot 1, GIDC', city: 'Rajkot', state_code: '24', pincode: '360001',
  gstin: '24AAPFU0939F1Z1', pan: null, phone: '9999999999', email: null, bank_name: 'SBI', account_name: 'Test Electronics',
  account_number: '123', ifsc: 'SBIN0000001', upi_id: 'test@sbi', logo_path: null, signature_path: null,
  invoice_prefix: 'INV', terms: 'Goods once sold will not be taken back.', locked_until: null,
};

const line = { item_id: 'i', description: 'SMPS 12V 2A', hsn: '8504', qty: 10, unit: 'pcs', rate_paise: 25000, discount_pct: 0,
  gst_rate: 18, taxable_paise: 250000, cgst_paise: 22500, sgst_paise: 22500, igst_paise: 0 };

export const doc: DocRow = {
  id: 'x', doc_no: 'INV/2026-27/0001', date: '2026-11-30', party_id: 'p', inter_state: false, place_of_supply: '24', status: 'active',
  freight_paise: 10000, packing_paise: 0, bill_discount_paise: 0, taxable_paise: 260000, cgst_paise: 23400, sgst_paise: 23400,
  igst_paise: 0, round_off_paise: 0, total_paise: 306800, notes: null,
  party: { id: 'p', name: 'Shah Traders', kind: 'customer', gstin: null, state_code: '24', phone: null, address: 'Rajkot', opening_balance_paise: 0, deleted_at: null },
  lines: Array.from({ length: 15 }, () => line),
};
