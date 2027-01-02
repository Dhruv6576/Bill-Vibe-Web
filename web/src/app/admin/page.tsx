import { Cloud, Download, FolderOpen, Images, LogOut, TriangleAlert } from 'lucide-react';
import { redirect } from 'next/navigation';
import { AppLogo } from '@/components/Brand';
import { formatDateTime } from '@/lib/month';
import { createServerSupabase } from '@/lib/supabase/server';
import { adminSignOut } from './actions';
import { AppKey, type KeyStatus } from './AppKey';
import { Idle } from './Idle';

type Run = { id: number; at: string; ok: boolean; account: string | null; folder_id: string | null };
type Page = { book: string; books: { id: string; name: string; is_test: boolean }[]; shop: string; key: KeyStatus; photos: { count: number; bytes: number }; runs: Run[] };
const LATE_MS = 30 * 60 * 60 * 1000; // nightly, but GitHub can start it some hours late

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const { book } = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc('admin_page', book && /^[0-9a-f-]{36}$/i.test(book) ? { p_book: book } : {});
  if (error?.message === 'log in again') redirect('/login?reason=idle');
  if (error) throw new Error(error.message);
  const { book: current, books, shop, key, photos, runs } = data as Page;
  const good = runs.find((r) => r.ok);
  const late = !good || new Date().getTime() - new Date(good.at).getTime() > LATE_MS;
  const mb = photos.bytes / 1024 / 1024;
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <Idle />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><AppLogo /><h1 className="text-lg font-semibold">Admin</h1></div>
        <form action={adminSignOut}><button className="btn"><LogOut aria-hidden />Log out</button></form>
      </header>

      <nav aria-label="Book" className="flex flex-wrap gap-2">
        {books.map((b) => (
          <a key={b.id} href={`/?book=${b.id}`} aria-current={b.id === current ? 'page' : undefined} className={`btn ${b.id === current ? 'btn-gold font-semibold' : ''}`}>{b.name}{b.is_test ? ' (test)' : ''}</a>
        ))}
      </nav>

      <AppKey key={current} book={current} status={key} shop={shop} />

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="section-title flex items-center gap-2"><Cloud className="size-4 text-gold" aria-hidden />Daily backup</h2>
          {runs.length > 0 && <span className={`chip ${late ? 'bg-pay-soft text-pay' : 'bg-receive-soft text-receive'}`}>{late ? 'Late' : 'Working'}</span>}
        </div>
        {runs.length === 0 ? <p className="text-muted-foreground">No backup noted here yet. The next nightly backup will show.</p> : <>
          {late && <p role="alert" className="flex items-center gap-2 rounded-md bg-pay-soft px-3 py-2 text-sm text-pay"><TriangleAlert className="size-4 shrink-0" aria-hidden />No good backup in the last 30 hours. Check the backup job on GitHub.</p>}
          {good && (
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Saved to Google Drive of</dt><dd className="font-medium break-all">{good.account ?? 'not known'}</dd>
              <dt className="text-muted-foreground">Last good backup</dt><dd className="font-medium">{formatDateTime(good.at)}</dd>
            </dl>
          )}
          {good?.folder_id && <a className="btn w-fit" href={`https://drive.google.com/drive/folders/${encodeURIComponent(good.folder_id)}?authuser=${encodeURIComponent(good.account ?? '')}`} target="_blank" rel="noreferrer"><FolderOpen aria-hidden />Open the folder</a>}
          <ul className="divide-y text-sm">
            {runs.map((r) => <li key={r.id} className="flex justify-between gap-3 py-2"><span>{formatDateTime(r.at)}</span><span className={r.ok ? 'text-receive' : 'font-semibold text-pay'}>{r.ok ? 'Saved' : 'Failed'}</span></li>)}
          </ul>
        </>}
        <p className="text-sm text-muted-foreground">Runs every night by itself, for all books together.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title flex items-center gap-2"><Download className="size-4 text-gold" aria-hidden />Manual backup</h2>
        <p className="text-muted-foreground">One Excel file with everything in this book: both shops, all months, deleted entries and the change history.</p>
        <a href={`/backup?book=${current}`} className="btn btn-gold w-fit font-semibold"><Download aria-hidden />Download full backup (Excel)</a>
      </section>

      <section className="card space-y-2">
        <h2 className="section-title flex items-center gap-2"><Images className="size-4 text-gold" aria-hidden />Photo storage</h2>
        <div className="flex justify-between text-sm"><span>{photos.count} proof photos, all books</span><span className="num">{mb.toFixed(1)} MB / 1024 MB</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-gold" style={{ width: `${Math.min(100, Math.max(mb / 10.24, photos.count ? 1 : 0))}%` }} /></div>
      </section>
    </main>
  );
}
