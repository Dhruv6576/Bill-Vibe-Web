import { redirect } from 'next/navigation';
import { Nav } from '@/components/Nav';
import { createServerSupabase } from '@/lib/supabase/server';
import { signOut } from '../login/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');

  const { data: owner } = await supabase.from('app_owner').select('user_id').maybeSingle();
  if (!owner) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6">
        <p className="text-lg">This account is not the owner of this BillVibe.</p>
        <form action={signOut}><button className="btn">Log out</button></form>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Nav />
      <main className="min-w-0 flex-1 p-4 pb-24 lg:p-8 lg:pb-8">{children}</main>
    </div>
  );
}
