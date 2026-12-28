'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useT } from '@/components/I18n';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';

/** A button that runs a server action on an id, optionally after an "are you sure?" dialog. */
export function ActionButton({ action, id, label, confirm, danger, quiet, icon, iconOnly }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; confirm?: string; danger?: boolean;
  quiet?: boolean; icon?: React.ReactNode;
  /** Round icon button (list rows): label becomes the tooltip. */
  iconOnly?: boolean;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const run = useSave(action);
  const go = async () => { const r = await run.run(id); if (r.ok) setAsking(false); };
  const busy = run.state === 'saving';

  return (
    <>
      {iconOnly ? (
        <button type="button" title={label} aria-label={label} disabled={busy} onClick={() => (confirm ? setAsking(true) : go())}
          className={`icon-btn needs-net ${danger ? 'text-pay hover:bg-pay/10' : 'text-muted-foreground hover:text-foreground'}`}>{icon}</button>
      ) : <button type="button" className={`btn needs-net ${quiet ? `btn-quiet ${danger ? 'text-pay hover:bg-pay/10' : ''}` : danger ? 'border-pay/40 text-pay hover:bg-pay/10' : ''}`}
        disabled={busy} onClick={() => (confirm ? setAsking(true) : go())}>
        {icon}{busy && !asking ? t('Working…') : label}
      </button>}
      {confirm && (
        <ConfirmDialog open={asking} onOpenChange={setAsking} title={label} message={confirm} action={label} danger={danger} busy={busy}
          onConfirm={go} error={run.state === 'error' ? <SaveStatus state={run.state} error={run.error} onRetry={run.retry} /> : undefined} />
      )}
      {!confirm && run.state === 'error' && <SaveStatus state={run.state} error={run.error} onRetry={run.retry} />}
    </>
  );
}
