'use client';
import { useEffect, useState } from 'react';

const tz = { timeZone: 'Asia/Kolkata' } as const;
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString('en-IN', { ...tz, ...o });

// Live India date and time in the top bar, as a small calendar tile. Renders nothing until mounted,
// so server and browser HTML match.
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;
  return (
    <div className="hidden shrink-0 items-center gap-3 md:flex" title="India time (IST)">
      <div className="w-10 overflow-hidden rounded-lg border text-center leading-none shadow-sm">
        <div className="bg-[linear-gradient(180deg,var(--gold-1),var(--gold-2))] py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#141311]">
          {fmt(now, { month: 'short' })}
        </div>
        <div className="bg-card py-1 text-base font-bold tabular-nums">{fmt(now, { day: 'numeric' })}</div>
      </div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">{fmt(now, { weekday: 'long' })}</div>
        <div className="text-xs text-muted-foreground">
          {fmt(now, { day: 'numeric', month: 'long', year: 'numeric' })} ·{' '}
          <span className="font-semibold text-foreground tabular-nums">
            {fmt(now, { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );
}
