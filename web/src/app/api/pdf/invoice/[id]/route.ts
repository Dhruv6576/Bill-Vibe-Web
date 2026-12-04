import { renderToBuffer } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import { createElement } from 'react';
import { getDocument, getShop } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { upiUri } from '@/lib/upi';
import { assetDataUri, pdfResponse } from '@/pdf/assets';
import { InvoicePdf } from '@/pdf/InvoicePdf';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response('Please log in', { status: 401 });

  const { id } = await params;
  const doc = await getDocument('invoice', id);
  const business = doc && await getShop(doc.shop_id);
  if (!doc || !business) return new Response('Not found', { status: 404 });

  const total = Number(doc.total_paise);
  const [logo, signature, upiQr] = await Promise.all([
    assetDataUri(business.logo_path),
    assetDataUri(business.signature_path),
    business.upi_id && total > 0 && doc.status === 'active' && doc.show_amounts !== false && doc.show_bank !== false
      ? QRCode.toDataURL(upiUri({ upiId: business.upi_id, payeeName: business.name, amountPaise: total, note: doc.doc_no }), { margin: 1 })
      : undefined,
  ]);
  const buf = await renderToBuffer(createElement(InvoicePdf, { doc, business, logo, signature, upiQr }) as Parameters<typeof renderToBuffer>[0]);
  return pdfResponse(buf, `${doc.doc_no!.replaceAll('/', '-')}.pdf`);
}
