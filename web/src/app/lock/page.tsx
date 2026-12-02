import { redirect } from 'next/navigation';
import { AppLogo } from '@/components/Brand';
import { safeNext } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';
import { LockForm } from './LockForm';

export default async function LockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');
  const next = safeNext((await searchParams).next);
  const [{ data: hasPin }, { data: business }] = await Promise.all([
    supabase.rpc('has_pin'),
    supabase.from('business_settings').select('name, contact_person').maybeSingle(),
  ]);
  const who = business?.contact_person?.split(' ')[0];

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6">
      <AppLogo />
      <div className="w-full max-w-xs rounded-3xl border bg-card p-6 text-center shadow-xl">
        <h1 className="text-xl font-semibold">{who ? `Welcome back, ${who}` : 'Welcome back'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {hasPin ? 'Locked after 15 minutes of no use. Enter your PIN.' : 'Locked after 15 minutes of no use. Enter your password.'}
        </p>
        <LockForm next={next} mode={hasPin ? 'pin' : 'password'} />
      </div>
      {!hasPin && <p className="max-w-xs text-center text-xs text-muted-foreground">Set a 4-digit PIN in Settings to unlock faster.</p>}
    </main>
  );
}
