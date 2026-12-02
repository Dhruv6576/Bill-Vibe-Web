'use client';

import { type House, Menu, Plus } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ALL, MOBILE_LEFT, MOBILE_RIGHT } from './navLinks';

const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

/** Chip-style mark: the brand is the board itself. */
function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect x="7" y="7" width="18" height="18" rx="3" fill="#a85a22" />
      {[11, 16, 21].map((p) => (
        <g key={p} stroke="#b9d4c6" strokeWidth="2" strokeLinecap="round">
          <path d={`M${p} 2v4M${p} 26v4M2 ${p}h4M26 ${p}h4`} />
        </g>
      ))}
    </svg>
  );
}

export function Nav({ businessName }: { businessName: string }) {
  const path = usePathname();
  const newInvoice = path.startsWith('/invoices/new');
  return (
    <>
      {/* PC: board-green rail. Active item carries a copper trace ending in a via. */}
      <nav aria-label="Main" className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-board px-3 py-5 text-board-ink lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 px-3">
          <Mark />
          <span className="min-w-0">
            <span className="block text-lg leading-tight font-semibold text-white">{businessName}</span>
            <span className="block text-sm">BillVibe</span>
          </span>
        </Link>
        <Link href="/invoices/new" className="btn btn-copper mb-5 w-full text-lg"><Plus aria-hidden />New invoice</Link>
        <ul className="space-y-0.5">
          {ALL.map(({ href, label, icon: Icon }) => {
            const active = isActive(path, href) && !(href === '/invoices' && newInvoice);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-12 items-center gap-3 rounded-lg px-3 text-[1.05rem] transition-colors ${active ? 'bg-board-2 font-semibold text-white' : 'hover:bg-white/5 hover:text-white'}`}>
                  {active && (
                    <span aria-hidden className="absolute top-1/2 -left-3 flex -translate-y-1/2 items-center">
                      <span className="h-0.5 w-3 bg-copper" />
                      <span className="size-2.5 rounded-full border-2 border-copper bg-board" />
                    </span>
                  )}
                  <Icon className="size-5 shrink-0" aria-hidden />{label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Phone: top bar */}
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-board px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white lg:hidden">
        <Mark />
        <span className="min-w-0 flex-1 truncate text-lg font-semibold">{businessName}</span>
        <Link href="/more" aria-label="More: purchases, payments, expenses, reports, settings"
          className="grid size-11 place-items-center rounded-lg hover:bg-white/10"><Menu className="size-6" aria-hidden /></Link>
      </header>

      {/* Phone: bottom bar with the main action in the middle */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE_LEFT.map((l) => <Tab key={l.href} {...l} active={isActive(path, l.href) && !newInvoice} />)}
        <Link href="/invoices/new" className="flex flex-col items-center justify-end gap-0.5 pb-1.5 text-sm font-semibold text-copper">
          <span className="-mt-6 grid size-14 place-items-center rounded-full bg-copper text-white shadow-[0_4px_0_0_#8c4917] ring-4 ring-white">
            <Plus className="size-7" aria-hidden />
          </span>
          Invoice
        </Link>
        {MOBILE_RIGHT.map((l) => <Tab key={l.href} {...l} active={isActive(path, l.href)} />)}
      </nav>
    </>
  );
}

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof House; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}
      className={`flex min-h-16 flex-col items-center justify-center gap-1 text-sm ${active ? 'font-semibold text-board' : 'text-muted'}`}>
      <Icon className="size-6" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
      {label}
    </Link>
  );
}

