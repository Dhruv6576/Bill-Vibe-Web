import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppSidebar, MobileTabs } from '@/components/Nav';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { createServerSupabase } from '@/lib/supabase/server';
import { signOut } from '../login/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');

  const [{ data: owner }, { data: business }, cookieStore] = await Promise.all([
    supabase.from('app_owner').select('user_id').maybeSingle(),
    supabase.from('business_settings').select('name').maybeSingle(),
    cookies(),
  ]);
  if (!owner) {
    return (
      <main className="mx-auto mt-16 max-w-md space-y-4 p-6">
        <p className="text-lg">This account is not the owner of this BillVibe.</p>
        <form action={signOut}><button className="btn">Log out</button></form>
      </main>
    );
  }
  const name = business?.name ?? 'Set up your business';

  return (
    <SidebarProvider defaultOpen={cookieStore.get('sidebar_state')?.value !== 'false'}>
      <AppSidebar businessName={name} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-xl sm:px-6">
          <SidebarTrigger className="-ml-1 rounded-full" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-[1240px] min-w-0 px-4 pt-6 pb-28 sm:px-6 md:pb-10 lg:px-8">{children}</main>
      </SidebarInset>
      <MobileTabs />
    </SidebarProvider>
  );
}
