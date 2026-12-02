import { redirect } from 'next/navigation';
import { Nav } from '@/components/Nav';
import { createServerSupabase } from '@/lib/supabase/server';
import { signOut } from '../login/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');

  const [{ data: owner }, { data: business }] = await Promise.all([
    supabase.from('app_owner').select('user_id').maybeSingle(),
    supabase.from('business_settings').select('name').maybeSingle(),
  ]);
  if (!owner) {
    return (
      <main className="mx-auto mt-16 max-w-md space-y-4 p-6">
        <p className="text-lg">This account is not the owner of this BillVibe.</p>
        <form action={signOut}><button className="btn">Log out</button></form>
      </main>
    );
  }

  return (
    <div className="lg:flex">
      <Nav businessName={business?.name ?? 'Set up your business'} />
      <main className="mx-auto w-full max-w-5xl min-w-0 px-4 pt-5 pb-28 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12">{children}</main>
    </div>
  );
}
