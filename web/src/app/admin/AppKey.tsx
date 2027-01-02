'use client';

import { Check, KeyRound, Lock, Printer, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { SaveResult } from '@/lib/save';
import { codesNew, keyEnable, keyTest, lockAll, pairStart, phoneRemove } from './actions';

export type KeyStatus = { enabled: boolean; tested: boolean; codes: number; phones: { id: string; name: string; last_used_at: string | null }[] };
const spaced = (code: string, n: number) => `${code.slice(0, n)}-${code.slice(n)}`;

/** A tap (holding the resistor icon in the Resistor Calc app) opens both shops; without it only `shop` opens. Set up in order: phone, test, codes, on. */
export function AppKey({ book, status, shop }: { book: string; status: KeyStatus; shop: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pairCode, setPairCode] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [ask, setAsk] = useState<'off' | 'codes' | 'lock' | { remove: string; name: string } | null>(null);

  const run = async <T,>(call: Promise<SaveResult<{ value: T }>>): Promise<{ value: T } | null> => {
    setBusy(true);
    const r = await call.catch((): SaveResult<{ value: T }> => ({ ok: false, error: 'Cannot reach the server. Check the internet and try again.' }));
    setBusy(false);
    setAsk(null);
    if (!r.ok) { toast.error(r.error); return null; }
    router.refresh();
    return r.data;
  };
  const connect = async () => { const r = await run(pairStart(book)); if (r) setPairCode(r.value); };
  const test = async () => {
    const r = await run(keyTest(book));
    if (r?.value) toast.success('The tap works.');
    else if (r) toast.error('No tap found. Hold the resistor icon (bottom left) in Resistor Calc for 2 seconds, until the phone buzzes, then press this within 1 minute.');
  };
  const newCodes = async () => { const r = await run(codesNew(book)); if (r) { setCodes(r.value); setSaved(false); } };
  const turn = async (on: boolean) => { if (await run(keyEnable(book, on))) toast.success(on ? 'App lock is on.' : 'App lock is off.'); };
  const print = () => {
    const w = window.open('', '_blank', 'width=480,height=640');
    if (!w || !codes) return;
    w.document.title = 'Munim backup codes';
    const pre = w.document.createElement('pre');
    pre.style.cssText = 'font: 20px/1.8 monospace; padding: 24px';
    pre.textContent = `Munim backup codes\nEach code opens both shops once, without the phone.\nOn the Munim shop website, open /login/backup and type one.\n\n${codes.map((c, i) => `${String(i + 1).padStart(2)}.  ${spaced(c, 5)}`).join('\n')}`;
    w.document.body.append(pre);
    w.print();
  };

  const ready = status.phones.length > 0 && status.tested && status.codes > 0 && (!codes || saved);
  const step = (done: boolean, title: string, body: React.ReactNode) => (
    <li className="flex gap-3">
      <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${done ? 'border-receive bg-receive-soft text-receive' : 'border-border text-muted-foreground'}`}>
        {done && <Check className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1 space-y-2"><p className="font-medium">{title}</p>{body}</div>
    </li>
  );

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="section-title flex items-center gap-2"><KeyRound className="size-4 text-gold" aria-hidden />App lock</h2>
        <span className={`chip ${status.enabled ? 'bg-receive-soft text-receive' : 'bg-muted text-muted-foreground'}`}>{status.enabled ? 'On' : 'Off'}</span>
      </div>
      <p className="text-muted-foreground">{`When on, the PIN, password or fingerprint opens only ${shop} in Munim. To open both shops, hold the resistor icon (bottom left) in Resistor Calc for 2 seconds (the phone buzzes once), then unlock within 1 minute.`}</p>

      <ol className="space-y-5">
        {step(status.phones.length > 0, 'Connect the phone', <>
          {status.phones.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
              <Smartphone className="size-4 text-muted-foreground" aria-hidden /><span>{p.name}</span>
              <button type="button" className="btn btn-quiet text-pay hover:bg-pay/10" disabled={busy} onClick={() => setAsk({ remove: p.id, name: p.name })}>Remove</button>
            </div>
          ))}
          {pairCode && (
            <div className="rounded-xl border border-gold/40 bg-gold/10 p-3">
              <p className="text-sm">In Resistor Calc, hold the resistor icon at the bottom left for 2 seconds and type this code within 10 minutes:</p>
              <p data-testid="pair-code" className="mt-1 font-mono text-2xl font-semibold tracking-widest">{spaced(pairCode, 4)}</p>
              <button type="button" className="btn mt-2" onClick={() => { setPairCode(null); router.refresh(); }}>Done</button>
            </div>
          )}
          {!pairCode && <button type="button" className="btn" disabled={busy} onClick={connect}>{status.phones.length ? 'Connect another phone' : 'Connect a phone'}</button>}
        </>)}
        {!status.enabled && step(status.tested, 'Test the tap', <>
          <p className="text-sm text-muted-foreground">Hold the resistor icon (bottom left) in Resistor Calc for 2 seconds, until the phone buzzes, then press this button within 1 minute.</p>
          <button type="button" className="btn" disabled={busy || !status.phones.length} onClick={test}>Test now</button>
        </>)}
        {step(status.codes > 0, 'Backup codes', <>
          <p className="text-sm text-muted-foreground">{`Print them and keep them safe at home. If the phone is lost, open /login/backup on the shop website and type one. Each works once. ${status.codes} left.`}</p>
          {codes && (
            <div className="space-y-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
              <ul data-testid="backup-codes" className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono">{codes.map((c) => <li key={c}>{spaced(c, 5)}</li>)}</ul>
              <p className="text-sm">These are shown only once.</p>
              <button type="button" className="btn" onClick={print}><Printer aria-hidden />Print</button>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-gold" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have printed or written down the codes</label>
            </div>
          )}
          <button type="button" className="btn" disabled={busy} onClick={() => (status.codes ? setAsk('codes') : newCodes())}>Make new codes</button>
        </>)}
      </ol>

      {status.enabled
        ? <div className="flex flex-wrap gap-3">
            <button type="button" className="btn" disabled={busy} onClick={() => setAsk('lock')}><Lock aria-hidden />Lock every device</button>
            <button type="button" className="btn btn-quiet text-pay hover:bg-pay/10" disabled={busy} onClick={() => setAsk('off')}>Turn off</button>
          </div>
        : <div className="space-y-2">
            <button type="button" className="btn btn-gold font-semibold" disabled={busy || !ready} onClick={() => turn(true)}>Turn on app lock</button>
            <p className="text-sm text-muted-foreground">{`Every device will show only ${shop} at once, until it is unlocked after a tap.`}</p>
          </div>}

      <ConfirmDialog open={ask === 'off'} onOpenChange={() => setAsk(null)} title="Turn off" action="Turn off" danger busy={busy}
        message="Both shops will open with only the PIN, password or fingerprint again." onConfirm={() => turn(false)} />
      <ConfirmDialog open={ask === 'lock'} onOpenChange={() => setAsk(null)} title="Lock every device" action="Lock every device" danger busy={busy}
        message="Every device in the shop must log in again with the password. Unsaved work there is lost." onConfirm={async () => { if (await run(lockAll(book))) toast.success('Every device is locked.'); }} />
      <ConfirmDialog open={ask === 'codes'} onOpenChange={() => setAsk(null)} title="Make new codes" action="Make new codes" busy={busy}
        message="The old printed codes will stop working." onConfirm={newCodes} />
      <ConfirmDialog open={typeof ask === 'object' && ask !== null} onOpenChange={() => setAsk(null)} title="Remove" action="Remove" danger busy={busy}
        message={`This phone can no longer open both shops: ${typeof ask === 'object' && ask ? ask.name : ''}`}
        onConfirm={() => { if (typeof ask === 'object' && ask) run(phoneRemove(book, ask.remove)); }} />
    </section>
  );
}
