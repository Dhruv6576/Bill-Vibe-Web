'use client';

import { LoaderCircle } from 'lucide-react';
import { useActionState, useRef, useState } from 'react';
import { lockedLogout, unlockWithPassword, unlockWithPin } from './actions';

export function LockForm({ next, mode }: { next: string; mode: 'pin' | 'password' }) {
  const [error, action, pending] = useActionState(mode === 'pin' ? unlockWithPin : unlockWithPassword, null);
  const [pin, setPin] = useState('');
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="mt-5 space-y-4">
      <form ref={form} action={(fd) => { setPin(''); return action(fd); }} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        {mode === 'pin' ? (
          <label className="relative block">
            <span className="sr-only">4-digit PIN</span>
            <input name="pin" value={pin} autoFocus required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" type="password"
              aria-invalid={!!error} disabled={pending}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPin(v);
                if (v.length === 4) setTimeout(() => form.current?.requestSubmit());
              }}
              className="absolute inset-0 h-full w-full cursor-text opacity-0" />
            <span aria-hidden className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`grid size-12 place-items-center rounded-2xl border-2 transition-colors ${i < pin.length ? 'border-gold bg-gold/15' : i === pin.length ? 'border-gold/60' : 'border-border'}`}>
                  {i < pin.length && <span className="size-3 rounded-full bg-gold" />}
                </span>
              ))}
            </span>
          </label>
        ) : (
          <>
            <label htmlFor="password" className="sr-only">Password</label>
            <input id="password" name="password" type="password" autoFocus required autoComplete="current-password" className="field w-full" placeholder="Password" />
            <button className="btn btn-gold w-full font-semibold" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden />}Unlock
            </button>
          </>
        )}
        {pending && mode === 'pin' && <p className="text-sm text-muted-foreground">Checking…</p>}
        {error && <p role="alert" className="rounded-xl bg-pay-soft px-3 py-2 text-sm text-pay">{error}</p>}
      </form>
      <form action={lockedLogout}>
        <button className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          {mode === 'pin' ? 'Forgot PIN? Log in with password' : 'Log out'}
        </button>
      </form>
    </div>
  );
}
