'use client';

import { LogOut, Plus, Zap } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, SidebarSeparator, useSidebar,
} from '@/components/ui/sidebar';
import { signOut } from '@/app/login/actions';
import { k } from '@/lib/i18n';
import { useT } from './I18n';
import { ALL, MOBILE_LEFT, MOBILE_RIGHT } from './navLinks';

const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));
const GROUPS = [
  { label: k('Billing'), hrefs: ['/', '/invoices', '/purchases', '/parcels'] },
  { label: k('Stock and parties'), hrefs: ['/items', '/parties'] },
  { label: k('Money'), hrefs: ['/payments', '/replacements', '/cash-sales', '/reminders', '/expenses', '/workers', '/reports'] },
  { label: k('Safety'), hrefs: ['/audit'] },
];

/** Square brand mark with the business initial. */
export function BrandMark({ name, className = 'size-8' }: { name: string; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-gradient-to-b from-gold-1 to-gold-3 text-[#141311] shadow-[0_2px_8px_rgba(0,0,0,.35)] ${className}`} aria-hidden>
      {name.trim() ? <span className="text-sm font-bold">{name.trim().charAt(0).toUpperCase()}</span> : <Zap className="size-4" />}
    </span>
  );
}

export function AppSidebar({ businessName }: { businessName: string }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  const newInvoice = path.startsWith('/invoices/new');
  const t = useT();

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/" prefetch onClick={close}>
                <BrandMark name={businessName} />
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-[0.95rem] font-bold tracking-tight text-white">{businessName}</span>
                  <span className="truncate text-xs text-white/45">{t('Munim, billing and stock')}</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="mt-2">
            <SidebarMenuButton asChild tooltip={t('New invoice')}
              className="gold-cta btn-gold h-10 justify-center rounded-full font-semibold hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:justify-start">
              <Link href="/invoices/new" onClick={close}><Plus />{t('New invoice')}</Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {GROUPS.map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel className="text-[0.68rem] font-semibold tracking-[0.12em] text-white/35 uppercase">{t(g.label)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {ALL.filter((l) => g.hrefs.includes(l.href)).map(({ href, label, icon: Icon }) => (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton asChild tooltip={t(label)} isActive={isActive(path, href) && !(href === '/invoices' && newInvoice)}>
                      <Link href={href} prefetch onClick={close}><Icon />{t(label)}</Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarSeparator className="mx-0 bg-white/10" />
        <SidebarMenu>
          {ALL.filter((l) => l.href === '/settings').map(({ href, label, icon: Icon }) => (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton asChild tooltip={t(label)} isActive={isActive(path, href)}>
                <Link href={href} prefetch onClick={close}><Icon />{t(label)}</Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <form action={signOut}>
              <SidebarMenuButton type="submit" tooltip={t('Log out')}><LogOut />{t('Log out')}</SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Phone: bottom tabs with the main action in the middle. */
export function MobileTabs() {
  const path = usePathname();
  const newInvoice = path.startsWith('/invoices/new');
  const t = useT();
  // Invoice and purchase forms have their own save bar at the bottom: no menu under it, more room to type.
  if (/^\/(invoices|purchases)\/(new|[^/]+\/edit)$/.test(path)) return null;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {MOBILE_LEFT.map((l) => <Tab key={l.href} {...l} active={isActive(path, l.href) && !newInvoice} />)}
      <Link href="/invoices/new" className="flex flex-col items-center justify-center gap-1 text-xs font-medium text-primary">
        <span className="btn-gold grid size-11 place-items-center rounded-full">
          <Plus className="size-6" aria-hidden />
        </span>
        <span className="sr-only">{t('New invoice')}</span>
      </Link>
      {MOBILE_RIGHT.map((l) => <Tab key={l.href} {...l} active={isActive(path, l.href)} />)}
    </nav>
  );
}

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: (typeof ALL)[number]['icon']; active: boolean }) {
  const t = useT();
  return (
    <Link href={href} prefetch aria-current={active ? 'page' : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? 'font-semibold text-gold' : 'text-muted-foreground'}`}>
      <Icon className="size-5" aria-hidden strokeWidth={active ? 2.25 : 1.75} />
      {t(label)}
    </Link>
  );
}
