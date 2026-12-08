'use client';

import { Fingerprint, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AppLogo } from '@/components/Brand';
import { useT } from '@/components/I18n';
import { fingerprintOffline, hasOfflinePin, keepStashedPin, offlineFingerprints, pinMatches } from '@/lib/deviceLock';

// Lock for when there is no internet (the server's PIN check cannot run). Shown when the app opens from the
// copy saved on the phone (public/sw.js marks it with window.__munimCopy) and after 15 idle minutes offline
// (IdleLock sends 'munim-offline-lock'). Fingerprint first, then the PIN kept on this phone.
export const OFFLINE_LOCK_EVENT = 'munim-offline-lock';
const MAX_TRIES = 5;
const WAIT_MS = 30_000;

let locked: boolean | null = null;
const listeners = new Set<() => void>();
const setLocked = (v: boolean) => { locked = v; listeners.forEach((l) => l()); };
const snapshot = () => (locked ??= !!(window as { __munimCopy?: number }).__munimCopy);
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const lock = () => setLocked(true);
  window.addEventListener(OFFLINE_LOCK_EVENT, lock);
  return () => { listeners.delete(cb); window.removeEventListener(OFFLINE_LOCK_EVENT, lock); };
};

export function OfflineLock() {
  const isLocked = useSyncExternalStore(subscribe, snapshot, () => false);
  // Inside the app online means the last unlock worked: its PIN becomes the offline PIN.
  useEffect(() => { if (!isLocked) keepStashedPin(); }, [isLocked]);
  if (!isLocked) return null;
  return createPortal(<LockScreen />, document.body);
}

function LockScreen() {
  const t = useT();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tries = useRef(0);
  const box = useRef<HTMLInputElement>(null);
  const hasFp = offlineFingerprints().length > 0;
  const hasPin = hasOfflinePin();

  const open = () => {
    document.getElementById('munim-copy-hide')?.remove();
    setLocked(false);
  };

  const finger = useCallback(async () => {
    setBusy(true);
    setError(null);
    if (await fingerprintOffline()) { open(); return; }
    setBusy(false);
    setError(t('Fingerprint not accepted. Enter your PIN.'));
    box.current?.focus();
  }, [t]);

  // Ask by itself once; after that only when the button is tapped.
  const asked = useRef(false);
  useEffect(() => {
    if (!hasFp || asked.current) return;
    asked.current = true;
    setTimeout(finger, 0);
  }, [hasFp, finger]);

  const check = async (v: string) => {
    if (tries.current >= MAX_TRIES) return;
    setBusy(true);
    const ok = await pinMatches(v);
    setBusy(false);
    setPin('');
    if (ok) { open(); return; }
    tries.current += 1;
    if (tries.current >= MAX_TRIES) {
      setError(t('Too many wrong PINs. Wait 30 seconds.'));
      setTimeout(() => { tries.current = 0; setError(null); }, WAIT_MS);
    } else setError(t('Wrong PIN. Try again.'));
    box.current?.focus();
  };

  return (
    <div id="offline-lock" role="dialog" aria-modal="true" aria-label={t('App locked')}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-background p-6">
      <AppLogo />
      <div className="w-full max-w-xs space-y-4 rounded-3xl border bg-card p-6 text-center shadow-xl">
        <h1 className="text-xl font-semibold">{t('App locked')}</h1>
        <p className="text-sm text-muted-foreground">{t('No internet. Unlock with your fingerprint or PIN to see the copy saved on this phone.')}</p>
        {!hasFp && !hasPin ? (
          <p className="rounded-xl bg-pay-soft px-3 py-2 text-sm text-pay">{t('Offline unlock is not set up on this phone yet. Connect to the internet and unlock once with your PIN.')}</p>
        ) : (
          <>
            {hasFp && (
              <button type="button" className="btn btn-gold h-auto w-full flex-col gap-1 py-3 font-semibold" disabled={busy} onClick={finger}>
                {busy ? <LoaderCircle className="size-8 animate-spin" aria-hidden /> : <Fingerprint className="size-8" aria-hidden />}
                {t('Unlock with fingerprint')}
              </button>
            )}
            {hasPin && (
              <label className="relative block">
                <span className="sr-only">4-digit PIN</span>
                <input ref={box} value={pin} autoFocus={!hasFp} inputMode="numeric" maxLength={4} autoComplete="off" type="password" disabled={busy}
                  onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setPin(v); if (v.length === 4) check(v); }}
                  className="absolute inset-0 h-full w-full cursor-text opacity-0" />
                <span aria-hidden className="flex justify-center gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={`grid size-12 place-items-center rounded-2xl border-2 ${i < pin.length ? 'border-gold bg-gold/15' : i === pin.length ? 'border-gold/60' : 'border-border'}`}>
                      {i < pin.length && <span className="size-3 rounded-full bg-gold" />}
                    </span>
                  ))}
                </span>
              </label>
            )}
            {error && <p role="alert" className="rounded-xl bg-pay-soft px-3 py-2 text-sm text-pay">{error}</p>}
          </>
        )}
        <button type="button" className="text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => window.location.reload()}>
          {t('Internet is back? Tap to reload')}
        </button>
      </div>
    </div>
  );
}
