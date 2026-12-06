'use client';

import { CloudOff, CloudUpload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useT } from '@/components/I18n';
import { formatINR } from '@/lib/gst';
import { formatDate } from '@/lib/month';
import { EMPTY, flushOutbox, type OutboxKind, outboxSnapshot, removeFromOutbox, subscribeOutbox } from '@/lib/outbox';

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); };
};
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
const useOutbox = () => useSyncExternalStore(subscribeOutbox, outboxSnapshot, () => EMPTY);

/**
 * Top bar: "No internet" while offline, or "N waiting to upload" once back. Also registers the offline
 * helper (public/sw.js), uploads waiting entries whenever the internet comes back, and marks the page
 * offline so other save buttons switch off (globals.css: [data-offline]).
 */
export function OfflineBar() {
  const t = useT();
  const router = useRouter();
  const online = useOnline();
  const waiting = useOutbox();
  const [busy, setBusy] = useState(false);

  useEffect(() => { navigator.serviceWorker?.register('/sw.js').catch(() => {}); }, []);
  useEffect(() => { document.documentElement.toggleAttribute('data-offline', !online); }, [online]);

  const sync = useCallback(async () => {
    const n = await flushOutbox();
    if (n) { toast.success(t('{n} saved on phone, now uploaded', { n })); router.refresh(); }
  }, [router, t]);
  const upload = async () => { setBusy(true); await sync(); setBusy(false); };

  useEffect(() => {
    if (!online) return;
    sync();
    const again = () => { if (document.visibilityState === 'visible') sync(); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [online, sync]);

  if (online && waiting.length === 0) return null;
  return (
    <div role="status" className={`flex items-center gap-2 border-b px-3 py-2 text-sm font-medium sm:px-6 ${online ? 'border-warn/40 bg-warn-soft text-warn' : 'border-pay/40 bg-pay-soft text-pay'}`}>
      {online ? <CloudUpload className="size-4 shrink-0" aria-hidden /> : <CloudOff className="size-4 shrink-0" aria-hidden />}
      <span className="flex-1">
        {online
          ? t('{n} entries saved on this phone, waiting to upload.', { n: waiting.length })
          : t('No internet. Showing the copy saved on this phone. Payments, expenses and cash sales still save and upload later; other saving needs internet.')}
      </span>
      {online && <button type="button" className="btn h-8" disabled={busy} onClick={upload}>{busy ? t('Working…') : t('Upload now')}</button>}
    </div>
  );
}

/** Entries of one kind still on the phone, shown above that page's list with a "Waiting to upload" mark. */
export function OutboxList({ kind }: { kind: OutboxKind }) {
  const t = useT();
  const rows = useOutbox().filter((e) => e.kind === kind);
  const [removing, setRemoving] = useState<string | null>(null);
  if (!rows.length) return null;
  return (
    <div className="rows border-warn/40">
      {rows.map((e) => (
        <div key={e.id} className="row flex-wrap bg-warn-soft/40">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warn-soft text-warn"><CloudUpload className="size-5" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{e.title}</span>
            <span className="flex flex-wrap items-center gap-x-2.5 text-sm text-muted-foreground">
              <span className="chip bg-warn-soft px-2 py-0 text-warn">{t('Waiting to upload')}</span>
              {e.input.date && <span className="whitespace-nowrap">{formatDate(e.input.date)}</span>}
              {e.error && <span className="text-pay">{t('Not saved')}: {e.error}</span>}
            </span>
          </span>
          <span className="num font-semibold whitespace-nowrap">{formatINR(e.amount)}</span>
          <span className="row-actions">
            <button type="button" className="btn btn-quiet text-pay hover:bg-pay/10" onClick={() => setRemoving(e.id)}>{t('Remove')}</button>
          </span>
        </div>
      ))}
      <ConfirmDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={t('Remove')} danger action={t('Remove')}
        message={t('Remove this entry from the phone? It was never uploaded, so it will be gone.')}
        onConfirm={() => { if (removing) removeFromOutbox(removing); setRemoving(null); }} />
    </div>
  );
}
