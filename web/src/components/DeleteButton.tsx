'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';
import { useT } from '@/components/I18n';

/** Two-step delete (soft delete: it goes to the Recycle bin in Settings). */
export function DeleteButton({ action, id, label, redirectTo }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; redirectTo?: string;
}) {
  const router = useRouter();
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const del = useSave(action);
  if (!confirming) {
    return <button type="button" className="btn btn-quiet text-pay hover:bg-pay/5" onClick={() => setConfirming(true)}><Trash2 aria-hidden />{label}</button>;
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-pay/30 bg-pay-soft/60 p-3">
      <span className="min-w-0 flex-1">{t('Sure? You can restore it later from Settings → Recycle bin.')}</span>
      <button type="button" className="btn btn-danger" disabled={del.state === 'saving'}
        onClick={async () => { const r = await del.run(id); if (!r.ok) return; if (redirectTo) router.push(redirectTo); else router.refresh(); }}>
        {t('Yes')}, {label.toLowerCase()}
      </button>
      <button type="button" className="btn" onClick={() => setConfirming(false)}>{t('No')}</button>
      <SaveStatus state={del.state} error={del.error} onRetry={del.retry} />
    </div>
  );
}
