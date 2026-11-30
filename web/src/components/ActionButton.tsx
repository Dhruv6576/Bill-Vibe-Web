'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';

/** A button that runs a server action on an id, optionally after a confirm step. */
export function ActionButton({ action, id, label, confirm, danger }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; confirm?: string; danger?: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const run = useSave(action);
  const go = async () => { const r = await run.run(id); if (r.ok) { setAsking(false); router.refresh(); } };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {confirm && asking ? (
        <>
          <span>{confirm}</span>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={run.state === 'saving'} onClick={go}>Yes</button>
          <button type="button" className="btn" onClick={() => setAsking(false)}>No</button>
        </>
      ) : (
        <button type="button" className="btn" disabled={run.state === 'saving'} onClick={() => (confirm ? setAsking(true) : go())}>{label}</button>
      )}
      {run.state === 'error' && <SaveStatus state={run.state} error={run.error} onRetry={run.retry} />}
    </div>
  );
}
