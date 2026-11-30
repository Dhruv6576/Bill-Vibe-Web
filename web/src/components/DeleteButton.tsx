'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';

/** Two-step delete (soft delete: it goes to the Recycle bin in Settings). */
export function DeleteButton({ action, id, label, redirectTo }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; redirectTo?: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const del = useSave(action);
  if (!confirming) return <button type="button" className="btn" onClick={() => setConfirming(true)}>{label}</button>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span>Sure? You can restore it from Settings → Recycle bin.</span>
      <button type="button" className="btn btn-danger" disabled={del.state === 'saving'}
        onClick={async () => { const r = await del.run(id); if (!r.ok) return; if (redirectTo) router.push(redirectTo); else router.refresh(); }}>
        Yes, {label.toLowerCase()}
      </button>
      <button type="button" className="btn" onClick={() => setConfirming(false)}>No</button>
      <SaveStatus state={del.state} error={del.error} onRetry={del.retry} />
    </div>
  );
}
