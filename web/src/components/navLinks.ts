import { BellRing, Boxes, FileSpreadsheet, HardHat, History, House, IndianRupee, ReceiptText, Settings, Truck, Users, Wallet } from 'lucide-react';

// Plain module (not 'use client') so server pages like /more can read the list too.
export const ALL = [
  { href: '/', label: 'Home', icon: House },
  { href: '/invoices', label: 'Invoices', icon: ReceiptText },
  { href: '/purchases', label: 'Purchases', icon: Truck },
  { href: '/items', label: 'Items & Stock', icon: Boxes },
  { href: '/parties', label: 'Parties', icon: Users },
  { href: '/payments', label: 'Payments', icon: IndianRupee },
  { href: '/reminders', label: 'Collect money', icon: BellRing },
  { href: '/expenses', label: 'Expenses', icon: Wallet },
  { href: '/workers', label: 'Workers', icon: HardHat },
  { href: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { href: '/audit', label: 'Change history', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings },
];
export const MOBILE_LEFT = [ALL[0], ALL[1]];
export const MOBILE_RIGHT = [{ ...ALL[3], label: 'Stock' }, ALL[4]];

export const MORE_LINKS = ALL.filter((l) => ![...MOBILE_LEFT, ...MOBILE_RIGHT].some((m) => m.href === l.href));
