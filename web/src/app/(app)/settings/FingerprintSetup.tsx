'use client';

import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startRegistration } from '@simplewebauthn/browser';
import { Fingerprint } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useT } from '@/components/I18n';
import { fingerprintRemoveAll, fingerprintSetup, fingerprintSetupOptions } from '@/app/lock/fingerprint';
import { forgetFingerprints, offlineFingerprints, rememberFingerprint } from '@/lib/deviceLock';

const noop = () => () => {};

/** Turn fingerprint unlock on for this phone (or off for all). The lock screen then asks for it before the PIN. */
export function FingerprintSetup({ phones }: { phones: number }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const supported = useSyncExternalStore(noop, () => browserSupportsWebAuthn(), () => true);
  const onThisPhone = useSyncExternalStore(noop, () => offlineFingerprints().length > 0, () => false) && phones > 0;

  const turnOn = async () => {
    setBusy(true);
    try {
      if (!(await platformAuthenticatorIsAvailable())) throw new Error(t('This phone has no fingerprint or screen lock set up.'));
      const o = await fingerprintSetupOptions();
      if (!o.ok) throw new Error(o.error);
      const resp = await startRegistration({ optionsJSON: o.data });
      const device = /android/i.test(navigator.userAgent) ? 'Android phone' : /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone' : 'Computer';
      const r = await fingerprintSetup(resp, device);
      if (!r.ok) throw new Error(r.error);
      rememberFingerprint({ id: r.data.id, transports: resp.response.transports });
      toast.success(t('Fingerprint is on for this phone.'));
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      toast.error(/NotAllowed|cancel|timed out/i.test(msg) || !msg ? t('Fingerprint was not saved. Try again.') : msg);
    }
    setBusy(false);
  };

  const turnOff = async () => {
    setBusy(true);
    const r = await fingerprintRemoveAll();
    setBusy(false);
    setAsking(false);
    if (!r.ok) { toast.error(r.error); return; }
    forgetFingerprints();
    toast.success(t('Fingerprint is off. The PIN unlocks the app.'));
    router.refresh();
  };

  return (
    <section className="card space-y-3">
      <h2 className="section-title flex items-center gap-2"><Fingerprint className="size-4 text-gold" aria-hidden />{t('Fingerprint unlock')}</h2>
      <p className="text-muted-foreground">
        {t('When the app locks, it asks for your fingerprint first. If the finger is not accepted, it asks for the PIN.')}
      </p>
      {!supported ? (
        <p className="text-sm text-pay">{t('This browser cannot use fingerprint. Open the app in Chrome.')}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {onThisPhone
            ? <span className="chip bg-receive-soft text-receive">{t('On for this phone')}</span>
            : <button type="button" className="btn btn-gold font-semibold" disabled={busy} onClick={turnOn}><Fingerprint aria-hidden />{t('Turn on for this phone')}</button>}
          {phones > 0 && <span className="text-sm text-muted-foreground">{t('{n} phones set up', { n: phones })}</span>}
          {phones > 0 && <button type="button" className="btn btn-quiet text-pay hover:bg-pay/10" disabled={busy} onClick={() => setAsking(true)}>{t('Turn off')}</button>}
        </div>
      )}
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={t('Turn off')} action={t('Turn off')} danger busy={busy}
        message={t('Turn off fingerprint on every phone? The PIN will unlock the app.')} onConfirm={turnOff} />
    </section>
  );
}
