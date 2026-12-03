'use client';

import { ArrowDownLeft, ArrowUpRight, Boxes, PackagePlus, Plus, ReceiptText, UserPlus, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useT } from '@/components/I18n';
import { k } from '@/lib/i18n';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const ITEMS = [
  [{ label: k('Invoice'), href: '/invoices/new', icon: ReceiptText }, { label: k('Purchase (stock arrived)'), href: '/purchases/new', icon: PackagePlus }],
  [{ label: k('Money received'), href: '/payments?new=1&direction=in', icon: ArrowDownLeft }, { label: k('Money paid'), href: '/payments?new=1&direction=out', icon: ArrowUpRight }, { label: k('Expense'), href: '/expenses', icon: Wallet }],
  [{ label: k('Party'), href: '/parties/new', icon: UserPlus }, { label: k('Item'), href: '/items/new', icon: Boxes }],
];

/** "+ Create" in the top bar. */
export function CreateMenu() {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="btn btn-gold h-10 rounded-full px-4 font-semibold"><Plus className="size-4" /><span className="hidden sm:inline">{t('Create')}</span></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t('Create new')}</DropdownMenuLabel>
        {ITEMS.map((group, i) => (
          <div key={i}>
            {i > 0 && <DropdownMenuSeparator />}
            {group.map(({ label, href, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild className="cursor-pointer py-2"><Link href={href}><Icon className="text-gold" />{t(label)}</Link></DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
