import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Empty, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { AREAS, type AuditRow, changes, linkFor, subject, verb } from '@/lib/audit';
import { createServerSupabase } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';

const PER_PAGE = 50;
const TONE: Record<string, string> = {
  Added: 'bg-receive-soft text-receive', Edited: 'bg-warn-soft text-warn', Cancelled: 'bg-pay-soft text-pay', Removed: 'bg-pay-soft text-pay',
  'Moved to recycle bin': 'bg-pay-soft text-pay', Voided: 'bg-pay-soft text-pay', Restored: 'bg-hover-2 text-foreground',
};

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ area?: string; page?: string }> }) {
  const t = await getT();
  const p = await searchParams;
  const area = p.area && AREAS[p.area] ? p.area : 'all';
  const page = Math.max(1, Math.floor(Number(p.page) || 1));

  const supabase = await createServerSupabase();
  const rows = must(await supabase.from('audit_log').select('id, at, table_name, row_id, action, old, new, actor')
    .in('table_name', AREAS[area].tables).order('id', { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE)) as AuditRow[];
  const more = rows.length > PER_PAGE;
  const shown = rows.slice(0, PER_PAGE);

  // Names for party and item ids mentioned on this page.
  const ids = (k: string) => [...new Set(shown.flatMap((r) => [r.new?.[k], r.old?.[k], r.table_name === k.replace('_id', '') ? r.row_id : null]).filter(Boolean) as string[])];
  const [parties, items] = await Promise.all([
    ids('party_id').length ? supabase.from('party').select('id, name').in('id', ids('party_id')) : { data: [] },
    ids('item_id').length ? supabase.from('item').select('id, name').in('id', ids('item_id')) : { data: [] },
  ]);
  const names = {
    party: new Map((parties.data ?? []).map((r) => [r.id as string, r.name as string])),
    item: new Map((items.data ?? []).map((r) => [r.id as string, r.name as string])),
  };

  const href = (patch: { area?: string; page?: number }) => {
    const a = patch.area ?? area, pg = patch.page ?? 1;
    const sp = new URLSearchParams();
    if (a !== 'all') sp.set('area', a);
    if (pg > 1) sp.set('page', String(pg));
    return `/audit${sp.size ? `?${sp}` : ''}`;
  };
  const byDay = Map.groupBy(shown, (r) => day(r.at));

  return (
    <div className="space-y-4">
      <PageHeader title={t('Change history')} sub={t('Every add, edit, cancel and delete, with the time. Kept by the database; it cannot be edited.')} />

      <div className="flex flex-wrap gap-2 border-b pb-3">
        {Object.entries(AREAS).map(([k, v]) => (
          <Link key={k} href={href({ area: k })}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${area === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-hover-2 hover:text-foreground'}`}>
            {v.label}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? <Empty>{t('No changes recorded here yet.')}</Empty> : (
        <div className="space-y-5">
          {[...byDay].map(([d, list]) => (
            <section key={d}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground">{d}</h2>
              <ol className="divide-y overflow-hidden rounded-2xl border bg-card">
                {list.map((r) => {
                  const v = verb(r);
                  const diff = changes(r, names);
                  const link = linkFor(r);
                  const what = subject(r, names);
                  return (
                    <li key={r.id} className="flex gap-3 px-4 py-2.5">
                      <time dateTime={r.at} className="num w-16 shrink-0 pt-0.5 text-xs text-muted-foreground">{time(r.at)}</time>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`chip ${TONE[v] ?? ''}`}>{v}</span>
                          {link ? <Link href={link} className="min-w-0 truncate font-medium hover:text-gold">{what}</Link> : <span className="min-w-0 truncate font-medium">{what}</span>}
                          {!r.actor && <span className="text-xs text-muted-foreground">by the system</span>}
                        </div>
                        {diff.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-sm">
                            {diff.slice(0, 8).map((c) => (
                              <li key={c.field} className="text-muted-foreground">
                                {c.field}: <span className="text-pay line-through decoration-1">{c.from}</span> <span aria-hidden>→</span><span className="sr-only">changed to</span> <span className="font-medium text-foreground">{c.to}</span>
                              </li>
                            ))}
                            {diff.length > 8 && <li className="text-xs text-muted-foreground">and {diff.length - 8} more</li>}
                          </ul>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}

      {(page > 1 || more) && (
        <nav className="flex items-center justify-between" aria-label={t('Pages')}>
          {page > 1 ? <Link href={href({ page: page - 1 })} className="btn"><ChevronLeft />{t('Newer')}</Link> : <span />}
          <span className="text-sm text-muted-foreground">{t('Page')} {page}</span>
          {more ? <Link href={href({ page: page + 1 })} className="btn">{t('Older')}<ChevronRight /></Link> : <span />}
        </nav>
      )}
    </div>
  );
}
