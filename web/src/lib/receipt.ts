// Payment message for WhatsApp. The owner taps Send in their own WhatsApp (wa.me link); nothing is sent automatically.
import { formatINR } from './gst';
import { formatDate } from './month';

const MODE: Record<string, string> = { cash: 'cash', upi: 'UPI', bank: 'bank transfer', cheque: 'cheque' };

export type ReceiptInput = {
  party: string; direction: 'in' | 'out'; amountPaise: number; date: string; mode: string; reference: string | null;
  balancePaise: number; business: { name: string; phone: string | null };
};

/** Plain English message. Balance is the party's balance now (positive = they owe us). */
export function paymentMessage(p: ReceiptInput): string {
  const how = `by ${MODE[p.mode] ?? p.mode}${p.reference ? ` (Ref ${p.reference})` : ''}`;
  const what = p.direction === 'in'
    ? `We have received ${formatINR(p.amountPaise)} from you on ${formatDate(p.date)} ${how}.`
    : `We have paid you ${formatINR(p.amountPaise)} on ${formatDate(p.date)} ${how}.`;
  const bal = p.balancePaise > 0 ? `Balance due from you: ${formatINR(p.balancePaise)}.`
    : p.balancePaise < 0 ? (p.direction === 'in' ? `Advance with us: ${formatINR(-p.balancePaise)}.` : `Balance we owe you: ${formatINR(-p.balancePaise)}.`)
      : 'Your account is fully settled.';
  return [`Dear ${p.party},`, what, bal, 'Thank you.', [p.business.name, p.business.phone].filter(Boolean).join('\n')].join('\n\n');
}

/** Indian number to wa.me form (91XXXXXXXXXX). Null when it is not a usable mobile number. */
export function waNumber(phone: string | null | undefined): string | null {
  let d = (phone ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return /^91[6-9]\d{9}$/.test(d) ? d : null;
}

export function waLink(phone: string | null | undefined, text: string): string | null {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

/** Message sent with an invoice PDF. */
export function invoiceMessage(p: { party: string; docNo: string; date: string; totalPaise: number; duePaise: number; business: { name: string; phone: string | null } }): string {
  const due = p.duePaise > 0 ? `Amount due: ${formatINR(p.duePaise)}.` : 'This invoice is fully paid.';
  return [`Dear ${p.party},`, `Please find attached invoice ${p.docNo} dated ${formatDate(p.date)} for ${formatINR(p.totalPaise)}.`, due, 'Thank you.',
    [p.business.name, p.business.phone].filter(Boolean).join('\n')].join('\n\n');
}

/** Polite payment reminder for a party that owes money. */
export function reminderMessage(p: {
  party: string; duePaise: number; bills: number; oldest: string | null; upiId?: string | null; business: { name: string; phone: string | null };
  /** Dues per shop; listed when more than one shop is owed. */
  byShop?: { name: string; duePaise: number }[];
}): string {
  const detail = p.bills > 0 && p.oldest ? ` (${p.bills} ${p.bills === 1 ? 'bill' : 'bills'}, oldest from ${formatDate(p.oldest)})` : '';
  return [
    `Dear ${p.party},`,
    `This is a friendly reminder that ${formatINR(p.duePaise)} is pending on your account with us${detail}.`,
    ...(p.byShop && p.byShop.length > 1 ? [p.byShop.map((s) => `${s.name}: ${formatINR(s.duePaise)}`).join('\n')] : []),
    `Please arrange the payment at the earliest.${p.upiId ? ` You can pay by UPI to ${p.upiId}.` : ''} Kindly ignore this if already paid.`,
    'Thank you.',
    [p.business.name, p.business.phone].filter(Boolean).join('\n'),
  ].join('\n\n');
}
