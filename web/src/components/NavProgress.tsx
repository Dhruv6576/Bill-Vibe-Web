'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Gold bar at the top of the screen from the moment a link is tapped until the new page is on screen,
 * so a tap always shows that something is happening (also for filters that only change ?query).
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [busy, setBusy] = useState(false);

  // New page shown: stop.
  useEffect(() => { setBusy(false); }, [path, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page, or a #hash
      setBusy(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // Never spin forever (a failed load, or the browser stayed put).
  useEffect(() => {
    if (!busy) return;
    const id = setTimeout(() => setBusy(false), 15_000);
    return () => clearTimeout(id);
  }, [busy]);

  if (!busy) return null;
  return (
    <div role="progressbar" aria-label="Loading" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-gold/20">
      <div className="nav-progress h-full w-1/3 bg-[linear-gradient(90deg,var(--gold-1),var(--gold-2))] shadow-[0_0_10px_var(--gold-2)]" />
    </div>
  );
}
