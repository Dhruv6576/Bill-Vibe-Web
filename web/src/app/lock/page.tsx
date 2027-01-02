import { redirect } from 'next/navigation';
import { AppLogo } from '@/components/Brand';
import { keyGate } from '@/lib/appKey';
import { safeNext } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';
import { LockForm } from './LockForm';
import { getT } from '@/lib/i18n/server';

export default async function LockPage({ searchParams }: { searchParams: Promise<{ next?: string; use?: string }> }) {
  const t = await getT();
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const [{ data: hasPin }, { data: business }, { data: keys }, gate] = await Promise.all([
    supabase.rpc('has_pin'),
    supabase.from('business_settings').select('name, contact_person').eq('id', 1).maybeSingle(),
    supabase.rpc('passkey_list'),
    keyGate(supabase),
  ]);
  // "Lock everything" was tapped: this login has to start again.
  if (gate && !gate.approved) redirect('/lock/end');
  const who = business?.contact_person?.split(' ')[0];
  // Forgot the PIN: unlock with the password instead, then set a new PIN in Settings.
  const usePassword = !hasPin || sp.use === 'password';

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6">
      <AppLogo />
      <div className="w-full max-w-xs rounded-3xl border bg-card p-6 text-center shadow-xl">
        <h1 className="text-xl font-semibold">{who ? `Welcome back, ${who}` : 'Welcome back'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {usePassword ? t('Locked. Enter your password.') : t('Locked. Enter your PIN.')}
        </p>
        <LockForm next={next} mode={usePassword ? 'password' : 'pin'} fingerprint={!usePassword && Array.isArray(keys) && keys.length > 0} />
      </div>
      {hasPin && usePassword && <p className="max-w-xs text-center text-xs text-muted-foreground">{t('Forgot your PIN? After unlocking, go to Settings, App lock PIN, and choose “Use your password instead” to set a new one.')}</p>}
      {!hasPin && <p className="max-w-xs text-center text-xs text-muted-foreground">{t('Set a 4-digit PIN in Settings to unlock faster.')}</p>}
    </main>
  );
}
