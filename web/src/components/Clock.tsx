'use client';
import { useEffect, useState } from 'react';

const tz = { timeZone: 'Asia/Kolkata' } as const;

// Live India time in the top bar. Renders nothing until mounted, so server and browser HTML match.
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;
  return (
    <div className="hidden shrink-0 flex-col items-end leading-tight lg:flex" title="India time (IST)">
      <span className="text-sm font-semibold tabular-nums">
        {now.toLocaleTimeString('en-IN', { ...tz, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}
      </span>
      <span className="text-xs text-muted-foreground">
        {now.toLocaleDateString('en-IN', { ...tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
      </span>
    </div>
  );
}
