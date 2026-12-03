'use client';

import { CircleCheck, CloudOff, LoaderCircle } from 'lucide-react';
import type { SaveState } from '@/lib/save';
import { useT } from '@/components/I18n';

/** Always-visible save feedback. On error the form keeps its values and offers Retry. */
export function SaveStatus({ state, error, onRetry }: { state: SaveState; error?: string; onRetry?: () => void }) {
  const t = useT();
  if (state === 'idle') return null;
  if (state === 'saving') {
    return <p role="status" className="inline-flex items-center gap-2 text-muted-foreground"><LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden />{t('Saving…')}</p>;
  }
  if (state === 'saved') {
    return <p role="status" className="inline-flex items-center gap-2 font-semibold text-receive"><CircleCheck className="size-5" aria-hidden />{t('Saved')} ✓</p>;
  }
  return (
    <div role="alert" className="flex w-full flex-wrap items-center gap-3 rounded-lg border-2 border-pay bg-pay-soft p-3 text-pay">
      <CloudOff className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1"><strong>{t('Not saved.')}</strong> {error}</span>
      {onRetry && <button type="button" className="btn btn-danger" onClick={onRetry}>{t('Retry')}</button>}
    </div>
  );
}
