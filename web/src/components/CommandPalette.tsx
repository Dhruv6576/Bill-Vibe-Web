'use client';

import { matches } from '@/lib/search';
import {
  ArrowDownLeft, ArrowUpRight, Boxes, FileText, PackagePlus, ReceiptText, Search, UserPlus, Users, Wallet,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { searchAll, type SearchHit } from '@/app/(app)/search/actions';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ALL } from './navLinks';
import { useT } from '@/components/I18n';
import { k } from '@/lib/i18n';

const ACTIONS = [
  { label: k('New invoice'), href: '/invoices/new', icon: ReceiptText, keys: 'bill sale' },
  { label: k('New purchase (stock arrived)'), href: '/purchases/new', icon: PackagePlus, keys: 'buy stock' },
  { label: k('Money received'), href: '/payments?new=1&direction=in', icon: ArrowDownLeft, keys: 'payment receive' },
  { label: k('Money paid'), href: '/payments?new=1&direction=out', icon: ArrowUpRight, keys: 'payment pay' },
  { label: k('New party'), href: '/parties/new', icon: UserPlus, keys: 'customer supplier' },
  { label: k('New item'), href: '/items/new', icon: Boxes, keys: 'product component' },
  { label: k('Add expense'), href: '/expenses', icon: Wallet, keys: 'expense cost' },
];
const KIND = { invoice: { icon: FileText, href: (id: string) => `/invoices/${id}`, label: k('Invoices') },
  party: { icon: Users, href: (id: string) => `/parties/${id}`, label: k('Parties') },
  item: { icon: Boxes, href: (id: string) => `/items/${id}`, label: k('Items') } } as const;

/** The search box in the top bar. Ctrl+K (or Cmd+K) opens it from anywhere. */
export function CommandPalette() {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => start(async () => setHits(await searchAll(q).catch(() => []))), 180);
    return () => clearTimeout(t);
  }, [q]);

  const go = (href: string) => { setOpen(false); setQ(''); setHits([]); router.push(href); };
  const needle = q.trim().toLowerCase();
  const match = (s: string) => matches(s, needle);
  const actions = ACTIONS.filter((a) => match(`${a.label} ${a.keys}`));
  const pages = ALL.filter((p) => match(p.label));
  const shownHits = needle.length >= 2 ? hits : [];

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="flex h-10 w-full max-w-md items-center gap-2 rounded-full border border-input bg-card px-4 text-sm text-muted-foreground transition-colors hover:border-gold-2/50">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">{t('Search invoices, parties, items…')}</span>
        <kbd className="hidden rounded-md border px-1.5 py-0.5 font-mono text-[0.7rem] sm:inline">{t('Ctrl K')}</kbd>
      </button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setQ(''); setHits([]); } }}>
        <DialogContent className="top-[18%] translate-y-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
          <DialogTitle className="sr-only">{t('Search')}</DialogTitle>
          <DialogDescription className="sr-only">{t('Find invoices, parties and items, or start a new entry')}</DialogDescription>
          <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-item]]:px-3 [&_[cmdk-item]]:py-2.5">
            <CommandInput placeholder={t('Type an invoice number, party, phone, item…')} value={q} onValueChange={setQ} />
            <CommandList className="max-h-[60vh]">
              <CommandEmpty>{pending ? t('Searching…') : t('Nothing found.')}</CommandEmpty>
              {(['invoice', 'party', 'item'] as const).map((k) => {
                const list = shownHits.filter((h) => h.kind === k);
                if (!list.length) return null;
                const { icon: Icon, href, label } = KIND[k];
                return (
                  <CommandGroup key={k} heading={t(label)}>
                    {list.map((h) => (
                      <CommandItem key={h.id} value={`${k}-${h.id}`} onSelect={() => go(href(h.id))}>
                        <Icon className="text-gold" />
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title}</span><span className="block truncate text-xs text-muted-foreground">{h.sub}</span></span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })}
              {actions.length > 0 && (
                <CommandGroup heading="Create">
                  {actions.map(({ label, href, icon: Icon }) => (
                    <CommandItem key={href} value={`a-${href}`} onSelect={() => go(href)}><Icon />{t(label)}</CommandItem>
                  ))}
                </CommandGroup>
              )}
              {pages.length > 0 && (
                <CommandGroup heading="Go to">
                  {pages.map(({ label, href, icon: Icon }) => (
                    <CommandItem key={href} value={`p-${href}`} onSelect={() => go(href)}><Icon />{t(label)}<CommandShortcut>{t('Page')}</CommandShortcut></CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
