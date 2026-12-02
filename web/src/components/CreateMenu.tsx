'use client';

import { ArrowDownLeft, ArrowUpRight, Boxes, PackagePlus, Plus, ReceiptText, UserPlus, Wallet } from 'lucide-react';
import Link from 'next/link';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const ITEMS = [
  [{ label: 'Invoice', href: '/invoices/new', icon: ReceiptText }, { label: 'Purchase (stock arrived)', href: '/purchases/new', icon: PackagePlus }],
  [{ label: 'Money received', href: '/payments?new=1&direction=in', icon: ArrowDownLeft }, { label: 'Money paid', href: '/payments?new=1&direction=out', icon: ArrowUpRight }, { label: 'Expense', href: '/expenses', icon: Wallet }],
  [{ label: 'Party', href: '/parties/new', icon: UserPlus }, { label: 'Item', href: '/items/new', icon: Boxes }],
];

/** "+ Create" in the top bar. */
export function CreateMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="btn btn-gold h-10 rounded-full px-4 font-semibold"><Plus className="size-4" /><span className="hidden sm:inline">Create</span></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Create new</DropdownMenuLabel>
        {ITEMS.map((group, i) => (
          <div key={i}>
            {i > 0 && <DropdownMenuSeparator />}
            {group.map(({ label, href, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild className="cursor-pointer py-2"><Link href={href}><Icon className="text-gold" />{label}</Link></DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
