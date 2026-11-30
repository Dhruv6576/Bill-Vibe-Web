'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ALL = [
  { href: '/', label: 'Home' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/purchases', label: 'Purchases' },
  { href: '/items', label: 'Items & Stock' },
  { href: '/parties', label: 'Parties' },
  { href: '/payments', label: 'Payments' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/reports', label: 'Reports' },
  { href: '/settings', label: 'Settings' },
];
const MOBILE = [
  { href: '/', label: 'Home' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/items', label: 'Items' },
  { href: '/parties', label: 'Parties' },
  { href: '/more', label: 'More' },
];

const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export function Nav() {
  const path = usePathname();
  return (
    <>
      <nav className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-3 lg:block">
        <p className="mb-4 px-3 text-xl font-bold">BillVibe</p>
        {ALL.map((l) => (
          <Link key={l.href} href={l.href}
            className={`block rounded-lg px-3 py-3 text-lg ${isActive(path, l.href) ? 'bg-blue-100 font-semibold text-blue-900' : 'hover:bg-slate-100'}`}>
            {l.label}
          </Link>
        ))}
      </nav>
      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-slate-200 bg-white lg:hidden">
        {MOBILE.map((l) => (
          <Link key={l.href} href={l.href}
            className={`flex min-h-14 items-center justify-center text-base ${isActive(path, l.href) ? 'font-bold text-blue-800' : 'text-slate-700'}`}>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

export const MORE_LINKS = ALL.filter((l) => !MOBILE.some((m) => m.href === l.href));
