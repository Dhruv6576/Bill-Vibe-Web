'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import { useSave } from '@/lib/useSave';
import { setLockedMonth } from './actions';
import { useT } from '@/components/I18n';

/** "GST filed up to" lock. Unlocking asks first. */
export function MonthLock({ lockedUntil }: { lockedUntil: string | null }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(setLockedMonth);
  const [month, setMonth] = useState(lockedUntil?.slice(0, 7) ?? '');
  const [askUnlock, setAskUnlock] = useState(false);
  const run = async (m: string | null) => { const r = await save.run(m); if (r.ok) { setAskUnlock(false); router.refresh(); } };

  return (
    <section className="card space-y-3">
      <h2 className="section-title">{t('GST filed up to')}</h2>
      <p className="text-muted-foreground">
        {lockedUntil ? <>{t('Locked up to')} <strong>{lockedUntil}</strong>. Bills on or before this date cannot be changed.</> : t('Nothing locked.')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="input w-auto" />
        <button type="button" className="btn btn-primary" disabled={!month || save.state === 'saving'} onClick={() => run(month)}>{t('Lock')}</button>
        {lockedUntil && !askUnlock && <button type="button" className="btn" onClick={() => setAskUnlock(true)}>{t('Unlock')}</button>}
        {askUnlock && (
          <>
            <span>{t('Unlock? Changing filed bills means the GST return must be corrected.')}</span>
            <button type="button" className="btn btn-danger" onClick={() => run(null)}>{t('Yes, unlock')}</button>
            <button type="button" className="btn" onClick={() => setAskUnlock(false)}>{t('No')}</button>
          </>
        )}
      </div>
      <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
    </section>
  );
}
