'use client';

import { startAuthentication } from '@simplewebauthn/browser';
import { Fingerprint, LoaderCircle } from 'lucide-react';
import { useActionState, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dropStashedPin, offlineFingerprints, rememberFingerprint, stashPin } from '@/lib/deviceLock';
import { lockedLogout, unlockWithPassword, unlockWithPin } from './actions';
import { fingerprintUnlockOptions, unlockWithFingerprint } from './fingerprint';
import { useT } from '@/components/I18n';

const noop = () => () => {};

export function LockForm({ next, mode, fingerprint: anyPhone = false }: { next: string; mode: 'pin' | 'password'; fingerprint?: boolean }) {
  // Fingerprint only on a device where it was turned on (kept in this browser). A laptop without it
  // never gets the fingerprint prompt: just the PIN or password.
  const mine = useSyncExternalStore(noop, () => offlineFingerprints().map((k) => k.id).join(','), () => '');
  const fingerprint = anyPhone && mine !== '';
  const t = useT();
  const [error, action, pending] = useActionState(mode === 'pin' ? unlockWithPin : unlockWithPassword, null);
  const [pin, setPin] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLInputElement>(null);

  // PIN screen: typing or clicking anywhere goes to the PIN box, so there is no need to aim at it.
  // It also takes focus back after a wrong PIN (the box is disabled while checking, which drops focus).
  useEffect(() => {
    if (mode !== 'pin') return;
    const grab = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab')) return;
      if ((e.target as HTMLElement | null)?.closest('button, a')) return;
      box.current?.focus();
    };
    window.addEventListener('keydown', grab);
    window.addEventListener('click', grab);
    return () => { window.removeEventListener('keydown', grab); window.removeEventListener('click', grab); };
  }, [mode]);
  useEffect(() => { if (!pending) box.current?.focus(); }, [pending]);
  // The typed PIN's hash is kept aside for offline unlock; dropped when the server says it was wrong.
  useEffect(() => { if (error || mode === 'password') dropStashedPin(); }, [error, mode]);

  // Fingerprint first (when turned on); a wrong finger or cancel falls back to the PIN boxes below.
  const [fpError, setFpError] = useState<string | null>(null);
  const [fpBusy, setFpBusy] = useState(false);
  const tryFingerprint = useCallback(async () => {
    setFpBusy(true);
    setFpError(null);
    const o = await fingerprintUnlockOptions().catch(() => null);
    if (!o?.ok) { setFpError(o?.error ?? t('Cannot reach the server. Check the internet and try again.')); setFpBusy(false); return; }
    try {
      const ids = mine.split(',');
      const resp = await startAuthentication({ optionsJSON: { ...o.data, allowCredentials: o.data.allowCredentials?.filter((c) => ids.includes(c.id)) } });
      rememberFingerprint({ id: resp.id });
      const r = await unlockWithFingerprint(resp, next);
      // Full page load, like the PIN: the app opens fresh.
      if ('go' in r) { window.location.assign(r.go); return; }
      setFpError(r.error);
    } catch {
      setFpError(t('Fingerprint not accepted. Enter your PIN.'));
    }
    setFpBusy(false);
    box.current?.focus();
  }, [next, t, mine]);
  // While the PIN is typed, wake the server function of the page that opens next (and Home), so it is
  // ready the moment the PIN is accepted instead of taking seconds to start (see proxy.ts, keep-awake ping).
  useEffect(() => {
    for (const p of new Set([next, '/'])) fetch(p, { method: 'HEAD', headers: { 'x-munim-warm': '1' } }).catch(() => {});
  }, [next]);

  // Ask by itself once per visit; after that only when the button is tapped.
  const asked = useRef(false);
  useEffect(() => {
    if (!fingerprint || mode !== 'pin' || asked.current) return;
    asked.current = true;
    setTimeout(tryFingerprint, 0);
  }, [fingerprint, mode, tryFingerprint]);

  return (
    <div className="mt-5 space-y-4">
      {fingerprint && mode === 'pin' && (
        <div className="space-y-2">
          <button type="button" className="btn btn-gold mx-auto h-auto w-full flex-col gap-1 py-3 font-semibold" disabled={fpBusy} onClick={tryFingerprint}>
            {fpBusy ? <LoaderCircle className="size-8 animate-spin" aria-hidden /> : <Fingerprint className="size-8" aria-hidden />}
            {t('Unlock with fingerprint')}
          </button>
          {fpError && <p role="alert" className="rounded-xl bg-pay-soft px-3 py-2 text-sm text-pay">{t(fpError)}</p>}
          <p className="text-sm text-muted-foreground">{t('or enter your PIN')}</p>
        </div>
      )}
      <form ref={form} action={(fd) => { setPin(''); return action(fd); }} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        {mode === 'pin' ? (
          <label className="relative block">
            <span className="sr-only">4-digit PIN</span>
            <input ref={box} name="pin" value={pin} autoFocus required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" type="password"
              aria-invalid={!!error} disabled={pending}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPin(v);
                if (v.length === 4) { stashPin(v); setTimeout(() => form.current?.requestSubmit()); }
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
            <label htmlFor="password" className="sr-only">{t('Password')}</label>
            <input id="password" name="password" type="password" autoFocus required autoComplete="current-password" className="field w-full" placeholder={t('Password')} />
            <button className="btn btn-gold w-full font-semibold" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden />}Unlock
            </button>
          </>
        )}
        {pending && mode === 'pin' && <p className="text-sm text-muted-foreground">{t('Checking…')}</p>}
        {error && <p role="alert" className="rounded-xl bg-pay-soft px-3 py-2 text-sm text-pay">{t(error)}</p>}
      </form>
      {mode === 'pin' && (
        <a href={`/lock?use=password&next=${encodeURIComponent(next)}`} className="block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Forgot PIN? Unlock with your password
        </a>
      )}
      <form action={lockedLogout}>
        <button className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t('Log out')}</button>
      </form>
    </div>
  );
}
