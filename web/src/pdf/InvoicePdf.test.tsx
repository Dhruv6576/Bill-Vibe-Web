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

test('renders the no-GST shop, the no-prices copy and parcels', async () => {
  const parcels = [[{ line: 1, qty: 6 }], [{ line: 1, qty: 4 }]];
  const variants = [
    { name: 'nogst', b: { ...business, id: 2, gst_registered: false, gstin: null }, d: { ...doc, status: 'active' as const } },
    { name: 'noprices', b: business, d: { ...doc, show_amounts: false, parcels } },
  ];
  for (const v of variants) {
    const buf = await renderToBuffer(<InvoicePdf doc={v.d} business={v.b} />);
    expect(buf.subarray(0, 4).toString()).toBe('%PDF');
    if (process.env.PDF_OUT) (await import('node:fs')).writeFileSync(`${process.env.PDF_OUT}/invoice-${v.name}.pdf`, buf);
  }
});
