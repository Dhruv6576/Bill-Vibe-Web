'use client';

import { search } from '@/lib/search';
import { CornerDownLeft, Plus, Search } from 'lucide-react';
import { useId, useState } from 'react';
import { useT } from '@/components/I18n';
import { Balance } from '@/components/Balance';

/** amount: a party's balance in paise (positive = to receive, green; negative = to pay, red). */
export type PickerOption = { id: string; label: string; sub?: string; amount?: number };

const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

/** Type-to-search list. Tap, or arrow keys and Enter, picks. Works the same on phone and PC. */
export function Picker({ label, placeholder, options, onPick, autoFocus, empty, add, onCreate, createLabel }: {
  label: string; placeholder: string; options: PickerOption[]; onPick: (id: string) => void; autoFocus?: boolean; empty?: React.ReactNode;
  /** Shown under the matches, e.g. a link to add a new one. */
  add?: React.ReactNode;
  /** With text typed and no exact match: a button to create a new one with that name. */
  onCreate?: (text: string) => void; createLabel?: (text: string) => string;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const matches = search(options, q, (o) => [o.label, o.sub]).slice(0, 8);
  const at = Math.min(active, Math.max(0, matches.length - 1));
  const pick = (id: string) => { onPick(id); setQ(''); setOpen(false); setActive(0); };

  return (
    <div className="relative">
      <label className="field">
        <span>{label}</span>
        <span className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={q} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off"
            role="combobox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open && matches[at] ? `${listId}-${at}` : undefined}
            className="pl-10"
            onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === 'Enter') { e.preventDefault(); if (matches[at]) pick(matches[at].id); }
              if (e.key === 'Escape') setOpen(false);
            }} />
        </span>
      </label>
      {open && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border bg-popover shadow-2xl shadow-black/40 ring-1 ring-black/5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95">
          <ul id={listId} role="listbox" aria-label={label} className="max-h-72 overflow-auto p-1.5">
            {matches.length === 0 ? (
              <li className="px-3 py-3 text-sm text-muted-foreground">{empty ?? t('Nothing found.')}</li>
            ) : matches.map((o, i) => (
              <li key={o.id} id={`${listId}-${i}`} role="option" aria-selected={i === at}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(o.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${i === at ? 'bg-hover-2' : ''}`}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold/15 text-xs font-semibold text-gold" aria-hidden>{initials(o.label)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.95rem] font-medium">{o.label}</span>
                    {o.sub && <span className="block truncate text-xs text-muted-foreground">{o.sub}</span>}
                  </span>
                  {o.amount !== undefined && <span className="shrink-0 text-right text-xs leading-tight [&_.block:first-child]:text-sm"><Balance paise={o.amount} stacked /></span>}
                  {i === at && <CornerDownLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          {matches.length > 0 && add && <div className="border-t px-3.5 py-2 text-xs text-muted-foreground">{add}</div>}
          {onCreate && q.trim() && !options.some((o) => o.label.trim().toLowerCase() === q.trim().toLowerCase()) && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onCreate(q.trim()); setQ(''); setOpen(false); }}
              className="flex w-full items-center gap-2 border-t px-3.5 py-3 text-left text-sm font-semibold text-gold hover:bg-hover-2">
              <Plus className="size-4 shrink-0" aria-hidden />{createLabel ? createLabel(q.trim()) : q.trim()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
