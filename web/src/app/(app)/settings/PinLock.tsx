'use client';

import { LockKeyhole } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import { useSave } from '@/lib/useSave';
import { resetPinWithPassword, setAppPin } from './actions';
import { useT } from '@/components/I18n';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/** Set or change the 4-digit PIN that unlocks the app after 15 minutes idle. */
export function PinLock({ hasPin }: { hasPin: boolean }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(setAppPin);
  const reset = useSave(resetPinWithPassword);
  // Forgot the PIN: the account password stands in for the old PIN.
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState('');
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const mismatch = again.length === 4 && pin !== again;
  const ready = pin.length === 4 && pin === again && (!hasPin || (forgot ? password.length > 0 : current.length === 4));
  const status = forgot ? reset : save;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = forgot ? await reset.run({ password, pin }) : await save.run({ current, pin });
    if (r.ok) { setCurrent(''); setPassword(''); setPin(''); setAgain(''); setForgot(false); router.refresh(); }
  };
  const box = (label: string, value: string, set: (v: string) => void, id: string) => (
    <label htmlFor={id} className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={value}
        onChange={(e) => set(digits(e.target.value))} className="field w-28 text-center font-mono text-lg tracking-[0.5em]" />
    </label>
  );

  return (
    <section className="card space-y-3">
      <h2 className="section-title flex items-center gap-2"><LockKeyhole className="size-4 text-gold" aria-hidden />{t('App lock PIN')}</h2>
      <p className="text-muted-foreground">
        After 15 minutes with no use, the app locks itself. {hasPin ? t('Your PIN unlocks it.') : t('Set a 4-digit PIN to unlock it quickly. Without a PIN, the password is asked.')} Five wrong PINs ask for the password.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        {hasPin && !forgot && box('Current PIN', current, setCurrent, 'pin-current')}
        {hasPin && forgot && (
          <label htmlFor="pin-password" className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t('Your login password')}</span>
            <input id="pin-password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} className="field w-56" />
          </label>
        )}
        {box(hasPin ? t('New PIN') : t('PIN'), pin, setPin, 'pin-new')}
        {box('Type it again', again, setAgain, 'pin-again')}
        <button className="btn btn-gold font-semibold" disabled={!ready || status.state === 'saving'}>{hasPin ? t('Change PIN') : t('Set PIN')}</button>
      </form>
      {hasPin && (
        <button type="button" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          onClick={() => { setForgot((f) => !f); setCurrent(''); setPassword(''); }}>
          {forgot ? t('I remember my PIN') : t('Forgot your PIN? Use your password instead')}
        </button>
      )}
      {mismatch && <p role="alert" className="text-sm text-pay">{t('The two PINs do not match.')}</p>}
      <SaveStatus state={status.state} error={status.error} onRetry={status.retry} />
    </section>
  );
}
