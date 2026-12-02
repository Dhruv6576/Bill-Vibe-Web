import { renderToBuffer } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import { expect, test } from 'vitest';
import { business, doc } from './fixtures';
import { InvoicePdf } from './InvoicePdf';

test('renders a PDF (15 lines, with UPI QR, and cancelled variant)', async () => {
  const upiQr = await QRCode.toDataURL('upi://pay?pa=test@sbi&pn=Test&am=3068.00&cu=INR');
  const long = { ...doc, status: 'long' as unknown as 'active', lines: Array.from({ length: 40 }, () => doc.lines[0]) };
  for (const d of [doc, { ...doc, status: 'cancelled' as const }, long]) {
    const buf = await renderToBuffer(<InvoicePdf doc={d} business={business} upiQr={upiQr} />);
    expect(buf.subarray(0, 4).toString()).toBe('%PDF');
    expect(buf.length).toBeGreaterThan(1000);
    // PDF_OUT=dir saves the sample for a visual check.
    if (process.env.PDF_OUT) (await import('node:fs')).writeFileSync(`${process.env.PDF_OUT}/invoice-${d.status}.pdf`, buf);
  }
});
