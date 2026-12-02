'use client';

import { LockKeyhole } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import { useSave } from '@/lib/useSave';
import { setAppPin } from './actions';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/** Set or change the 4-digit PIN that unlocks the app after 15 minutes idle. */
export function PinLock({ hasPin }: { hasPin: boolean }) {
  const router = useRouter();
  const save = useSave(setAppPin);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const mismatch = again.length === 4 && pin !== again;
  const ready = pin.length === 4 && pin === again && (!hasPin || current.length === 4);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await save.run({ current, pin });
    if (r.ok) { setCurrent(''); setPin(''); setAgain(''); router.refresh(); }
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
      <h2 className="section-title flex items-center gap-2"><LockKeyhole className="size-4 text-gold" aria-hidden />App lock PIN</h2>
      <p className="text-muted-foreground">
        After 15 minutes with no use, the app locks itself. {hasPin ? 'Your PIN unlocks it.' : 'Set a 4-digit PIN to unlock it quickly. Without a PIN, the password is asked.'} Five wrong PINs ask for the password.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        {hasPin && box('Current PIN', current, setCurrent, 'pin-current')}
        {box(hasPin ? 'New PIN' : 'PIN', pin, setPin, 'pin-new')}
        {box('Type it again', again, setAgain, 'pin-again')}
        <button className="btn btn-gold font-semibold" disabled={!ready || save.state === 'saving'}>{hasPin ? 'Change PIN' : 'Set PIN'}</button>
      </form>
      {mismatch && <p role="alert" className="text-sm text-pay">The two PINs do not match.</p>}
      <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
    </section>
  );
}
