'use client';

import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { useT } from '@/components/I18n';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** "Are you sure?" box: a title, one sentence, Cancel and the action. Danger actions are red. */
export function ConfirmDialog({ open, onOpenChange, title, message, action, onConfirm, busy, danger, error }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; message: React.ReactNode; action: string;
  onConfirm: () => void; busy?: boolean; danger?: boolean; error?: React.ReactNode;
}) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent showCloseButton={false} className="max-w-[calc(100%-2rem)] gap-5 rounded-2xl border bg-card p-6 shadow-2xl shadow-black/50 sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-4 text-left">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${danger ? 'bg-pay-soft text-pay' : 'bg-gold/15 text-gold'}`}>
            <TriangleAlert className="size-5" aria-hidden />
          </span>
          <span className="space-y-1.5">
            <DialogTitle className="text-lg leading-snug font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-[0.95rem] leading-relaxed text-muted-foreground">{message}</DialogDescription>
          </span>
        </DialogHeader>
        {error}
        <DialogFooter className="gap-2 sm:gap-2">
          <button type="button" className="btn h-10 px-5" disabled={busy} onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button type="button" className={`btn h-10 px-5 font-semibold ${danger ? 'btn-danger' : 'btn-gold'}`} disabled={busy} onClick={onConfirm}>
            {busy && <LoaderCircle className="motion-safe:animate-spin" aria-hidden />}{busy ? t('Working…') : action}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
