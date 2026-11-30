/** NPCI UPI payment link, used for the QR code on invoices. */
export function upiUri({ upiId, payeeName, amountPaise, note }: { upiId: string; payeeName: string; amountPaise: number; note?: string }): string {
  let uri = `upi://pay?pa=${upiId.trim()}&pn=${encodeURIComponent(payeeName.trim())}`;
  if (amountPaise > 0) uri += `&am=${(amountPaise / 100).toFixed(2)}`;
  uri += '&cu=INR';
  if (note) uri += `&tn=${encodeURIComponent(note)}`;
  return uri;
}
