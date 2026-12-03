'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useT } from '@/components/I18n';
import { SaveStatus } from '@/components/SaveStatus';
import type { SaveResult } from '@/lib/save';
import { useSave } from '@/lib/useSave';

/** Delete with an "are you sure?" dialog (soft delete: it goes to the Recycle bin in Settings). */
export function DeleteButton({ action, id, label, redirectTo }: {
  action: (id: string) => Promise<SaveResult<unknown>>; id: string; label: string; redirectTo?: string;
}) {
  const router = useRouter();
  const t = useT();
  const [open, setOpen] = useState(false);
  const del = useSave(action);
  const go = async () => {
    const r = await del.run(id);
    if (!r.ok) return;
    setOpen(false);
    if (redirectTo) router.push(redirectTo); else router.refresh();
  };
  return (
    <>
      <button type="button" className="btn btn-quiet text-pay hover:bg-pay/10" onClick={() => setOpen(true)}><Trash2 aria-hidden />{label}</button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={label} danger busy={del.state === 'saving'} action={label} onConfirm={go}
        message={t('Sure? You can restore it later from Settings → Recycle bin.')}
        error={del.state === 'error' ? <SaveStatus state={del.state} error={del.error} onRetry={del.retry} /> : undefined} />
    </>
  );
}
