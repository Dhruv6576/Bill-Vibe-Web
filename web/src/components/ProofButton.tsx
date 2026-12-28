'use client';

import { Camera, ImagePlus, LoaderCircle, Paperclip, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addProof, listProofs, type Proof, removeProof } from '@/app/(app)/proofs/actions';
import { useT } from '@/components/I18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ProofKind } from '@/lib/proofs';

/** Shrinks a phone photo to 1280 px grey JPEG (~60-150 KB): cheques, UPI screenshots and bills stay readable, 1 GB holds ~10,000. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = 'grayscale(1) contrast(1.1)'; // proofs need text, not colour; grey JPEGs are much smaller
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.6, 0.5, 0.4]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 250 * 1024) return blob;
  }
  throw new Error('Photo is too large');
}

/** Uploads one or more photos as proof for an entry. Returns an error message or null. */
export async function uploadProofs(kind: ProofKind, id: string, files: FileList | File[]): Promise<string | null> {
  for (const f of Array.from(files)) {
    let blob: Blob;
    try { blob = await shrinkPhoto(f); } catch { return `Could not read ${f.name}. Use a JPG or PNG photo.`; }
    const form = new FormData();
    form.set('kind', kind); form.set('id', id); form.set('file', new File([blob], 'proof.jpg', { type: 'image/jpeg' }));
    const r = await addProof(form);
    if (!r.ok) return r.error;
  }
  return null;
}

/** 📎 button on an entry: see, add and remove proof photos (cheque, UPI screenshot, bank slip, bill). */
export function ProofButton({ kind, id, count, label }: { kind: ProofKind; id: string; count: number; label?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [proofs, setProofs] = useState<Proof[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = async () => setProofs(await listProofs(kind, id));
  const onOpen = (o: boolean) => { setOpen(o); setError(null); setConfirm(null); if (o) { setProofs(null); void load(); } };
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError(null);
    const err = await uploadProofs(kind, id, files);
    if (err) setError(err);
    await load(); setBusy(false);
  };
  const remove = async (pid: string) => {
    setBusy(true);
    const r = await removeProof(pid);
    if (!r.ok) setError(r.error);
    setConfirm(null); await load(); setBusy(false);
  };

  return (
    <>
      <button type="button" onClick={() => onOpen(true)} title={t('Proof photos')}
        className={`${label ? 'btn' : 'icon-btn'} relative z-10 shrink-0 ${count ? 'border-gold/50 text-gold' : 'text-muted-foreground hover:text-foreground'}`}>
        <Paperclip className="size-4" aria-hidden />
        {label ? (count ? t('Proof photos ({n})', { n: count }) : t('Add proof photo'))
          : count ? <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] leading-4 font-bold text-[#141311]">{count}</span>
          : <span className="sr-only">{t('Add proof photo')}</span>}
      </button>
      <Dialog open={open} onOpenChange={(o) => !busy && onOpen(o)}>
        <DialogContent className="max-w-[calc(100%-2rem)] gap-4 rounded-2xl border bg-card p-6 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('Proof photos')}</DialogTitle>
            <DialogDescription>{t('Cheque, UPI screenshot, bank slip or bill. Photos are made smaller before saving.')}</DialogDescription>
          </DialogHeader>
          {proofs === null ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 motion-safe:animate-spin" />{t('Loading…')}</div>
          ) : proofs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('No photos yet.')}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {proofs.map((p) => (
                <div key={p.id} className="overflow-hidden rounded-xl border bg-muted">
                  <a href={p.url} target="_blank" rel="noopener" className="block aspect-[4/3]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                    <img src={p.url} alt={t('Proof photo')} className="size-full object-cover" />
                  </a>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-xs">
                    <a href={p.url} target="_blank" rel="noopener" className="font-semibold text-gold hover:underline">{t('Open')}</a>
                    {confirm === p.id ? (
                      <span className="flex gap-1">
                        <button type="button" className="btn btn-danger h-7 px-2 text-xs" disabled={busy} onClick={() => remove(p.id)}>{t('Remove')}</button>
                        <button type="button" className="btn h-7 px-2 text-xs" onClick={() => setConfirm(null)}>{t('Cancel')}</button>
                      </span>
                    ) : (
                      <button type="button" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-pay-soft hover:text-pay"
                        aria-label={t('Remove photo')} onClick={() => setConfirm(p.id)}><Trash2 className="size-4" /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-pay-soft px-3 py-2 text-sm text-pay">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <label className={`btn btn-gold font-semibold ${busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
              {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" /> : <Camera className="size-4" />}
              {busy ? t('Saving…') : t('Take photo')}
              <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
            <label className={`btn ${busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
              <ImagePlus className="size-4" />{t('Choose from gallery')}
              <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Photo picker for a form that is not saved yet: button plus small previews, each removable. Picking again adds more. */
export function PhotoPicker({ photos, onChange, label }: { photos: File[]; onChange: (files: File[]) => void; label: string }) {
  const t = useT();
  const urls = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const [big, setBig] = useState<number | null>(null); // which preview is open full size
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="btn h-auto min-h-9 max-w-full cursor-pointer py-1.5 text-left whitespace-normal">
        <Paperclip className="size-4" aria-hidden />{photos.length ? t('Add more photos') : label}
        <input type="file" accept="image/*" multiple className="sr-only"
          onChange={(e) => { onChange([...photos, ...Array.from(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
      {urls.map((u, i) => (
        <span key={u} className="relative">
          <button type="button" onClick={() => setBig(i)} aria-label={t('Open photo {n}', { n: i + 1 })} className="block rounded-lg">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a picked file */}
            <img src={u} alt={t('Photo {n}', { n: i + 1 })} className="size-14 rounded-lg border object-cover" />
          </button>
          <button type="button" aria-label={t('Remove photo {n}', { n: i + 1 })} onClick={() => onChange(photos.filter((_, j) => j !== i))}
            className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-xs text-background shadow">×</button>
        </span>
      ))}
      <Dialog open={big !== null} onOpenChange={(o) => !o && setBig(null)}>
        <DialogContent className="max-w-[min(96vw,48rem)] p-3">
          <DialogHeader>
            <DialogTitle>{t('Photo {n}', { n: (big ?? 0) + 1 })}</DialogTitle>
            <DialogDescription>{t('Not saved yet. It is uploaded when you save.')}</DialogDescription>
          </DialogHeader>
          {big !== null && urls[big] && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a picked file */}
              <img src={urls[big]} alt={t('Photo {n}', { n: big + 1 })} className="max-h-[75vh] w-full rounded-lg object-contain" />
              <div className="flex justify-between gap-2">
                <button type="button" className="btn" disabled={big === 0} onClick={() => setBig(big - 1)}>{t('Previous')}</button>
                <button type="button" className="btn text-pay" onClick={() => { onChange(photos.filter((_, j) => j !== big)); setBig(null); }}>{t('Remove')}</button>
                <button type="button" className="btn" disabled={big === urls.length - 1} onClick={() => setBig(big + 1)}>{t('Next')}</button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
