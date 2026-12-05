import { todayIST } from '@/lib/fy';
import { fetchAll } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { buildWorkbook, fullExportSheets } from '@/reports/excel';

// Everything, including deleted/cancelled rows and the audit log. A manual copy on top of the nightly backup.
const TABLES = ['business_settings', 'party', 'item', 'stock_movement', 'invoice', 'invoice_line', 'purchase', 'purchase_line',
  'payment', 'expense', 'cash_sale', 'worker', 'worker_day', 'worker_payment', 'audit_log'];

export async function GET() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response('Please log in', { status: 401 });

  const tables = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await fetchAll(t)] as const)));
  const buf = await buildWorkbook(fullExportSheets(tables));
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="billvibe-backup-${todayIST()}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
