'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';

/** A button that runs a server action on an id, optionally after a confirm step. */
export function ActionButton({ action, id, label, confirm, danger, quiet, icon }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; confirm?: string; danger?: boolean;
  quiet?: boolean; icon?: React.ReactNode;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const run = useSave(action);
  const go = async () => { const r = await run.run(id); if (r.ok) { setAsking(false); router.refresh(); } };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${asking ? 'w-full justify-end rounded-lg bg-pay-soft/60 p-2' : ''}`}>
      {confirm && asking ? (
        <>
          <span className="mr-auto">{confirm}</span>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={run.state === 'saving'} onClick={go}>
            {run.state === 'saving' ? 'Working…' : 'Yes'}
          </button>
          <button type="button" className="btn" onClick={() => setAsking(false)}>No</button>
        </>
      ) : (
        <button type="button" className={`btn ${quiet ? `btn-quiet ${danger ? 'text-pay hover:bg-pay/5' : ''}` : ''}`}
          disabled={run.state === 'saving'} onClick={() => (confirm ? setAsking(true) : go())}>
          {icon}{run.state === 'saving' ? 'Working…' : label}
        </button>
      )}
      {run.state === 'error' && <SaveStatus state={run.state} error={run.error} onRetry={run.retry} />}
    </div>
  );
}
