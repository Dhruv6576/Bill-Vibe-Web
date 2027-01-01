import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { shiftMonth } from '@/lib/month';
import { MonthPick } from './MonthPick';

/** Title row: optional back link above, actions on the right. */
export function PageHeader({ title, back, children, sub }: {
  title: React.ReactNode; back?: { href: string; label: string }; children?: React.ReactNode; sub?: React.ReactNode;
}) {
  return (
    <header className="space-y-1">
      {back && (
        <Link href={back.href} className="-ml-1 inline-flex items-center gap-1 py-1 font-medium text-primary hover:underline">
          <ChevronLeft className="size-5" aria-hidden />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{title}</h1>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
      {sub && <div className="text-muted-foreground">{sub}</div>}
    </header>
  );
}

/** ‹ November 2026 › — tap the name to pick any month. Keeps other query params. */
export function MonthNav({ month, path, keep = {} }: { month: string; path: string; keep?: Record<string, string | undefined> }) {
  const href = (m: string) => {
    const p = new URLSearchParams({ ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v)) as Record<string, string>, month: m });
    return `${path}?${p}`;
  };
  return (
    <nav aria-label="Month" className="inline-flex h-10 items-center rounded-full border bg-card p-1">
      <Link href={href(shiftMonth(month, -1))} prefetch aria-label="Previous month" className="grid size-8 place-items-center rounded-full hover:bg-hover-2">
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <MonthPick month={month} path={path} keep={keep} />
      <Link href={href(shiftMonth(month, 1))} prefetch aria-label="Next month" className="grid size-8 place-items-center rounded-full hover:bg-hover-2">
        <ChevronRight className="size-5" aria-hidden />
      </Link>
    </nav>
  );
}

export { SearchBox } from './SearchBox';

/** Segmented filter links. */
export function Seg({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="seg">
      {items.map((i) => <Link key={i.label} href={i.href} prefetch aria-current={i.active ? 'true' : undefined}>{i.label}</Link>)}
    </div>
  );
}

/** Empty list: say what to do next. */
export function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-card/60 p-6 text-muted-foreground">
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Label + big number. */
export function Stat({ label, children, tone = '' }: { label: string; children: React.ReactNode; tone?: string }) {
  return (
    <div className="card">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className={`num mt-1 text-xl font-semibold ${tone}`}>{children}</div>
    </div>
  );
}

/** Small secondary facts under a row title, spaced apart. */
export function Meta({ children }: { children: React.ReactNode }) {
  return <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-muted-foreground">{children}</span>;
}
