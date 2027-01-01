'use client';

import { CalendarDays } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useT } from '@/components/I18n';
import { monthLabel } from '@/lib/month';

/** The month name between the arrows: tap it to jump to any month. */
export function MonthPick({ month, path, keep }: { month: string; path: string; keep: Record<string, string | undefined> }) {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className="relative">
      <button type="button" title={t('Choose month')} aria-label={`${t('Choose month')}: ${monthLabel(month)}`} onClick={() => input.current?.showPicker()}
        className="flex h-8 min-w-32 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold hover:bg-hover-2">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden />{monthLabel(month)}
      </button>
      <input key={month} ref={input} type="month" min="2000-01" max="2099-12" defaultValue={month} tabIndex={-1} aria-hidden
        className="pointer-events-none absolute inset-0 size-full opacity-0"
        onChange={(e) => {
          if (!e.target.value || !e.target.validity.valid) return;
          const p = new URLSearchParams(Object.entries(keep).filter((x): x is [string, string] => !!x[1]));
          p.set('month', e.target.value);
          router.push(`${path}?${p}`);
        }} />
    </span>
  );
}
