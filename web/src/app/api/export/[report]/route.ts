import { todayIST } from '@/lib/fy';
import { safeMonth } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { loadReportData } from '@/reports/data';
import { buildWorkbook } from '@/reports/excel';
import { type Report, REPORTS, reportSheets } from '@/reports/sheets';

export async function GET(req: Request, { params }: { params: Promise<{ report: string }> }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response('Please log in', { status: 401 });

  const { report } = await params;
  if (!REPORTS.includes(report as Report)) return new Response('Unknown report', { status: 404 });
  const month = safeMonth(new URL(req.url).searchParams.get('month') ?? undefined, todayIST().slice(0, 7));

  const buf = await buildWorkbook(reportSheets(report as Report, await loadReportData(month)));
  const name = report === 'all' ? `CA-pack-${month}` : `${report}-${month}`;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
