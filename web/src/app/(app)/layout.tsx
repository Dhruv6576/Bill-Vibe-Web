import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppSidebar, MobileTabs } from '@/components/Nav';
import { CommandPalette } from '@/components/CommandPalette';
import { CreateMenu } from '@/components/CreateMenu';
import { Clock } from '@/components/Clock';
import { IdleLock } from '@/components/IdleLock';
import { LockButton } from '@/components/LockButton';
import { NavProgress } from '@/components/NavProgress';
import { OfflineBar } from '@/components/Offline';
import { SavedPages } from '@/components/SavedPages';
import { shopMode } from '@/lib/appKey';
import { OfflineLock } from '@/components/OfflineLock';
import { Suspense } from 'react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageSwitch } from '@/components/I18n';
import { getT } from '@/lib/i18n/server';
import { Toaster } from '@/components/ui/sonner';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { createServerSupabase } from '@/lib/supabase/server';
import { signOut } from '../login/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');

  const [{ data: owner }, { data: business }, cookieStore, { data: book, error: bookError }, mode] = await Promise.all([
    supabase.from('app_owner').select('user_id').maybeSingle(),
    supabase.from('business_settings').select('name').eq('id', 1).maybeSingle(),
    cookies(),
    supabase.from('book').select('name, is_test').maybeSingle(),
    shopMode(),
  ]);
  if (!owner) {
    return (
      <main className="mx-auto mt-16 max-w-md space-y-4 p-6">
        <p className="text-lg">This account is not the owner of this Munim account.</p>
        <form action={signOut}><button className="btn">Log out</button></form>
      </main>
    );
  }
  // The database hides even the book's name from a login that "Lock everything" ended (see lock/end).
  if (!book && !bookError) redirect('/lock/end');
  const name = business?.name ?? (await getT())('Set up your business');

  return (
    <SidebarProvider defaultOpen={cookieStore.get('sidebar_state')?.value !== 'false'}>
      <AppSidebar businessName={name} />
      <SidebarInset data-one-shop={mode === 'one' || undefined}>
        <header className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-1.5 border-b bg-background/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:h-16 sm:gap-2 sm:px-6">
          <SidebarTrigger className="-ml-1 rounded-full" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <Clock />
          <div className="flex min-w-0 flex-1 justify-center px-1"><CommandPalette /></div>
          <CreateMenu />
          <LanguageSwitch />
          <ThemeToggle />
          <LockButton />
        </header>
        <OfflineBar />
        <OfflineLock />
        {book?.is_test && (
          <div role="status" className="border-b border-warn/40 bg-warn-soft px-4 py-2 text-center text-sm font-semibold text-warn">
            {(await getT())('Test data: you are in the practice book. Nothing here touches the real accounts.')}
          </div>
        )}
        <main className="mx-auto w-full max-w-[1440px] min-w-0 px-3 pt-3 pb-24 sm:px-6 sm:pt-5 md:pb-10 2xl:px-8">{children}</main>
      </SidebarInset>
      <MobileTabs />
      <Toaster />
      <IdleLock />
      <SavedPages mode={mode} />
      <Suspense><NavProgress /></Suspense>
    </SidebarProvider>
  );
}
