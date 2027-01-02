import type { NextRequest } from 'next/server';
import { todayIST } from '@/lib/fy';
import { createServerSupabase } from '@/lib/supabase/server';
import { buildWorkbook, fullExportSheets } from '@/reports/excel';

// Everything of one book, including deleted/cancelled rows and the audit log. A manual copy on top of the nightly backup.
const TABLES = ['business_settings', 'party', 'item', 'stock_movement', 'invoice', 'invoice_line', 'purchase', 'purchase_line', 'purchase_parcel',
  'payment', 'expense', 'cash_sale', 'replacement', 'worker', 'worker_day', 'worker_payment', 'audit_log'];

export async function GET(request: NextRequest) {
  const supabase = await createServerSupabase();
  const book = request.nextUrl.searchParams.get('book');
  const results = await Promise.all(TABLES.map((t) => supabase.rpc('admin_export', { p_book: book, p_table: t })));
  const failed = results.find((r) => r.error)?.error;
  // A file called full backup must never miss a table.
  if (failed) return new Response(failed.message === 'log in again' ? 'Please log in again' : 'The backup could not be made. Try again.', { status: failed.message === 'log in again' ? 401 : 500 });
  const buf = await buildWorkbook(fullExportSheets(Object.fromEntries(TABLES.map((t, i) => [t, results[i].data as Record<string, unknown>[]]))));
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="munim-full-backup-${todayIST()}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
