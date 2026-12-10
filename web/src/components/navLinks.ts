import { BadgeIndianRupee, BellRing, Boxes, FileSpreadsheet, HardHat, History, House, IndianRupee, Package, ReceiptText, RefreshCw, Settings, Truck, Users, Wallet } from 'lucide-react';

import { k } from '@/lib/i18n';

// Plain module (not 'use client') so server pages like /more can read the list too.
export const ALL = [
  { href: '/', label: k('Home'), icon: House },
  { href: '/invoices', label: k('Invoices'), icon: ReceiptText },
  { href: '/purchases', label: k('Purchases'), icon: Truck },
  { href: '/parcels', label: k('Parcels'), icon: Package },
  { href: '/items', label: k('Items & Stock'), icon: Boxes },
  { href: '/parties', label: k('Parties'), icon: Users },
  { href: '/payments', label: k('Payments'), icon: IndianRupee },
  { href: '/replacements', label: k('Replacements'), icon: RefreshCw },
  { href: '/cash-sales', label: k('Cash sales'), icon: BadgeIndianRupee },
  { href: '/reminders', label: k('Collect money'), icon: BellRing },
  { href: '/expenses', label: k('Expenses'), icon: Wallet },
  { href: '/workers', label: k('Workers'), icon: HardHat },
  { href: '/reports', label: k('Reports'), icon: FileSpreadsheet },
  { href: '/audit', label: k('Change history'), icon: History },
  { href: '/settings', label: k('Settings'), icon: Settings },
];
export const MOBILE_LEFT = [ALL[0], ALL[1]];
export const MOBILE_RIGHT = [{ ...ALL[4], label: k('Stock') }, ALL[5]];

export const MORE_LINKS = ALL.filter((l) => ![...MOBILE_LEFT, ...MOBILE_RIGHT].some((m) => m.href === l.href));
