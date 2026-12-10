'use client';

import { LoaderCircle, Search } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';

/** Search as you type: the list updates a moment after each key (no Enter needed). Hidden filters stay in the link. */
export function SearchBox({ q, placeholder, keep = {} }: { q: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  const router = useRouter();
  const path = usePathname();
  const [text, setText] = useState(q);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keepKey = JSON.stringify(keep);

  const go = (value: string) => {
    const p = new URLSearchParams(Object.entries(JSON.parse(keepKey) as Record<string, string | undefined>).filter((e): e is [string, string] => !!e[1]));
    if (value.trim()) p.set('q', value.trim());
    start(() => router.replace(p.size ? `${path}?${p}` : path, { scroll: false }));
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <form className="relative order-first min-w-0 basis-full sm:order-none sm:basis-56 sm:flex-1" role="search"
      onSubmit={(e) => { e.preventDefault(); clearTimeout(timer.current); go(text); }}>
      {pending
        ? <LoaderCircle className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground motion-safe:animate-spin" aria-hidden />
        : <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />}
      <input name="q" value={text} placeholder={placeholder} aria-label={placeholder} className="input pl-10" type="search" autoComplete="off"
        onChange={(e) => { const v = e.target.value; setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => go(v), 200); }} />
    </form>
  );
}
