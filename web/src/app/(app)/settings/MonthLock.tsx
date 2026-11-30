'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import { useSave } from '@/lib/useSave';
import { setLockedMonth } from './actions';

/** "GST filed up to" lock. Unlocking asks first. */
export function MonthLock({ lockedUntil }: { lockedUntil: string | null }) {
  const router = useRouter();
  const save = useSave(setLockedMonth);
  const [month, setMonth] = useState(lockedUntil?.slice(0, 7) ?? '');
  const [askUnlock, setAskUnlock] = useState(false);
  const run = async (m: string | null) => { const r = await save.run(m); if (r.ok) { setAskUnlock(false); router.refresh(); } };

  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-bold">GST filed up to</h2>
      <p className="text-slate-600">
        {lockedUntil ? <>Locked up to <strong>{lockedUntil}</strong>. Bills on or before this date cannot be changed.</> : 'Nothing locked.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        <button type="button" className="btn btn-primary" disabled={!month || save.state === 'saving'} onClick={() => run(month)}>Lock</button>
        {lockedUntil && !askUnlock && <button type="button" className="btn" onClick={() => setAskUnlock(true)}>Unlock</button>}
        {askUnlock && (
          <>
            <span>Unlock? Changing filed bills means the GST return must be corrected.</span>
            <button type="button" className="btn btn-danger" onClick={() => run(null)}>Yes, unlock</button>
            <button type="button" className="btn" onClick={() => setAskUnlock(false)}>No</button>
          </>
        )}
      </div>
      <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
    </section>
  );
}
