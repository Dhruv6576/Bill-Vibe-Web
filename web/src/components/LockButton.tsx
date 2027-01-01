'use client';

import { LockKeyhole } from 'lucide-react';
import { useT } from '@/components/I18n';
import { lockScreen } from '@/components/IdleLock';

/** Header button: locks the app at once. */
export function LockButton() {
  const t = useT();
  return (
    <button type="button" onClick={() => lockScreen('/lock/now')} title={t('Lock now')} aria-label={t('Lock now')}
      className="grid size-9 shrink-0 place-items-center rounded-full border border-input text-muted-foreground transition-colors hover:bg-hover-2 hover:text-foreground">
      <LockKeyhole className="size-4" aria-hidden />
    </button>
  );
}
