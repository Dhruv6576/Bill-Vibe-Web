// Turns raw audit_log rows (written by a database trigger on every change) into plain sentences.
import { formatINR } from './gst';

export type AuditRow = {
  id: number; at: string; table_name: string; row_id: string | null; action: 'INSERT' | 'UPDATE' | 'DELETE';
  old: Record<string, unknown> | null; new: Record<string, unknown> | null; actor: string | null;
};
export type Names = { party: Map<string, string>; item: Map<string, string> };

export const AREAS: Record<string, { label: string; tables: string[] }> = {
  all: { label: 'All', tables: ['invoice', 'purchase', 'payment', 'expense', 'cash_sale', 'party', 'item', 'stock_movement', 'business_settings', 'app_owner', 'worker', 'worker_day', 'worker_payment'] },
  invoice: { label: 'Invoices', tables: ['invoice'] },
  purchase: { label: 'Purchases', tables: ['purchase'] },
  payment: { label: 'Payments', tables: ['payment'] },
  expense: { label: 'Expenses', tables: ['expense'] },
  cash_sale: { label: 'Cash sales', tables: ['cash_sale'] },
  party: { label: 'Parties', tables: ['party'] },
  item: { label: 'Items', tables: ['item'] },
  stock: { label: 'Stock', tables: ['stock_movement'] },
  worker: { label: 'Workers', tables: ['worker', 'worker_day', 'worker_payment'] },
  settings: { label: 'Settings', tables: ['business_settings', 'app_owner'] },
};

const HIDDEN = new Set(['id', 'created_at', 'updated_at', 'fy', 'seq']);
const FIELD: Record<string, string> = {
  doc_no: 'Number', party_id: 'Party', item_id: 'Item', place_of_supply: 'Place of supply', inter_state: 'Inter-state',
  total_paise: 'Total', taxable_paise: 'Taxable value', amount_paise: 'Amount', opening_balance_paise: 'Opening balance (shop 1)', opening_balance_2_paise: 'Opening balance (shop 2)',
  sale_rate_paise: 'Sale rate', purchase_rate_paise: 'Purchase rate', freight_paise: 'Freight', packing_paise: 'Packing',
  bill_discount_paise: 'Discount', round_off_paise: 'Round off', cgst_paise: 'CGST', sgst_paise: 'SGST', igst_paise: 'IGST',
  gst_rate: 'GST %', low_stock_qty: 'Low stock level', state_code: 'State', supplier_bill_no: 'Supplier bill no.',
  deleted_at: 'In recycle bin since', locked_until: 'GST filed up to', invoice_prefix: 'Invoice prefix', upi_id: 'UPI ID',
  ifsc: 'IFSC', gstin: 'GSTIN', pan: 'PAN', logo_path: 'Logo', signature_path: 'Signature', contact_person: 'Contact person',
};
const label = (k: string) => FIELD[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replaceAll('_', ' ');

export function show(k: string, v: unknown, names: Names): string {
  if (v === null || v === undefined || v === '') return '—';
  if (k.endsWith('_paise')) return formatINR(Number(v));
  if (k === 'party_id') return names.party.get(String(v)) ?? 'a party';
  if (k === 'item_id') return names.item.get(String(v)) ?? 'an item';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}

/** Fields that changed in an edit, ignoring bookkeeping columns. */
export function changes(row: AuditRow, names: Names): { field: string; from: string; to: string }[] {
  const o = row.old, n = row.new;
  if (row.action !== 'UPDATE' || !o || !n) return [];
  return Object.keys(n)
    .filter((k) => !HIDDEN.has(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k]))
    .map((k) => ({ field: label(k), from: show(k, o[k], names), to: show(k, n[k], names) }));
}

/** "Added", "Edited", "Cancelled", "Moved to recycle bin", ... */
export function verb(row: AuditRow): string {
  if (row.action === 'INSERT') return 'Added';
  if (row.action === 'DELETE') return 'Removed';
  const o = row.old ?? {}, n = row.new ?? {};
  if (!o.deleted_at && n.deleted_at) return 'Moved to recycle bin';
  if (o.deleted_at && !n.deleted_at) return 'Restored';
  if (o.status !== n.status && n.status === 'cancelled') return 'Cancelled';
  if (o.status !== n.status && n.status === 'active') return 'Restored';
  if (o.voided !== n.voided) return n.voided ? 'Voided' : 'Restored';
  return 'Edited';
}

const KIND: Record<string, string> = { opening: 'Opening stock', purchase: 'Bought', sale: 'Sold', made: 'Made', used: 'Used', adjust: 'Stock correction' };

/** One line saying what the row is: "Invoice SHE/2026-27/0008 for Mahalaxmi Electricals, ₹28,853.00". */
export function subject(row: AuditRow, names: Names): string {
  const r = row.new ?? row.old ?? {};
  const party = r.party_id ? names.party.get(String(r.party_id)) : undefined;
  const money = (k: string) => formatINR(Number(r[k] ?? 0));
  switch (row.table_name) {
    case 'invoice': return `Invoice ${r.doc_no}${party ? ` for ${party}` : ''}, ${money('total_paise')}`;
    case 'purchase': return `Purchase${r.supplier_bill_no ? ` bill ${r.supplier_bill_no}` : ''}${party ? ` from ${party}` : ''}, ${money('total_paise')}`;
    case 'payment':
      if (r.mode === 'transfer') return `Party transfer: ${party ?? 'a party'} ${r.direction === 'in' ? 'paid' : 'was paid'} ${money('amount_paise')} (${r.reference})`;
      return `${r.direction === 'in' ? 'Money received from' : 'Money paid to'} ${party ?? 'a party'}, ${money('amount_paise')} by ${r.mode}`;
    case 'expense': return `Expense: ${r.category}, ${money('amount_paise')}`;
    case 'cash_sale': return `Cash sale${r.note ? `: ${r.note}` : ''}, ${money('amount_paise')} by ${r.mode}`;
    case 'party': return `Party ${r.name}`;
    case 'item': return `Item ${r.name}`;
    case 'stock_movement': {
      const item = names.item.get(String(r.item_id)) ?? 'an item';
      const q = Number(r.qty);
      return `${KIND[String(r.kind)] ?? 'Stock'}: ${r.kind === 'adjust' && q > 0 ? '+' : ''}${q} of ${item}${r.reason ? ` (${r.reason})` : ''}`;
    }
    case 'business_settings': return 'Business details';
    case 'app_owner': return 'Owner account';
    case 'worker': return `Worker ${r.name}`;
    case 'worker_day': return `Attendance ${r.date}: ${String(r.kind).replace('_', ' ')}${r.hours ? ` ${r.hours} h` : ''}`;
    case 'worker_payment': return `Worker ${r.kind === 'advance' ? 'advance' : 'salary'} for ${r.month}`;
    default: return row.table_name;
  }
}

/** Page for the changed record, when it has one. */
export function linkFor(row: AuditRow): string | null {
  const r = row.new ?? row.old ?? {};
  const id = row.row_id;
  switch (row.table_name) {
    case 'invoice': return id ? `/invoices/${id}` : null;
    case 'purchase': return id ? `/purchases/${id}` : null;
    case 'party': return id ? `/parties/${id}` : null;
    case 'item': return id ? `/items/${id}` : null;
    case 'payment': return r.party_id ? `/parties/${r.party_id}` : null;
    case 'stock_movement': return r.item_id ? `/items/${r.item_id}` : null;
    case 'business_settings': return '/settings';
    case 'worker': return id ? `/workers/${id}` : null;
    case 'worker_day': case 'worker_payment': return r.worker_id ? `/workers/${r.worker_id}` : null;
    default: return null;
  }
}
