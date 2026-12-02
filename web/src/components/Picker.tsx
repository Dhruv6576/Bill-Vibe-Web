'use client';

import { Search } from 'lucide-react';
import { useId, useState } from 'react';

export type PickerOption = { id: string; label: string; sub?: string };

/** Type-to-search list. Tap (or Enter) picks. Works the same on phone and PC. */
export function Picker({ label, placeholder, options, onPick, autoFocus, empty }: {
  label: string; placeholder: string; options: PickerOption[]; onPick: (id: string) => void; autoFocus?: boolean; empty?: React.ReactNode;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const listId = useId();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter((o) => words.every((w) => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(w))).slice(0, 8);
  const pick = (id: string) => { onPick(id); setQ(''); setOpen(false); };

  return (
    <div className="relative">
      <label className="field">
        <span>{label}</span>
        <span className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={q} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off"
            role="combobox" aria-expanded={open} aria-controls={listId} className="pl-10"
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); if (matches[0]) pick(matches[0].id); }
              if (e.key === 'Escape') setOpen(false);
            }} />
        </span>
      </label>
      {open && (
        <ul id={listId} role="listbox" aria-label={`${label}: matches`}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-xl border border-border bg-white p-1 shadow-lg shadow-primary/10">
          {matches.length === 0 ? (
            <li className="px-3 py-3 text-muted-foreground">{empty ?? 'Nothing found.'}</li>
          ) : matches.map((o) => (
            <li key={o.id}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.id)}
                className="flex w-full flex-col items-start rounded-lg px-3 py-2.5 text-left hover:bg-accent focus:bg-accent">
                <span className="font-medium">{o.label}</span>
                {o.sub && <span className="text-sm text-muted-foreground">{o.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
