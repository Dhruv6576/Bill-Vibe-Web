'use client';

import { Eye, LoaderCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { toSaveError } from '@/lib/save';

/** On phones: opens the share sheet (WhatsApp) with the PDF file. Elsewhere: downloads it. Plus a "View" link. */
export function SharePdfButton({ url, filename, label = 'Share PDF', text }: { url: string; filename: string; label?: string; text?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const share = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Could not make the PDF (${res.status})`);
      const file = new File([await res.blob()], filename, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: filename, text });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(toSaveError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={share} disabled={busy}>
        {busy ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Share2 aria-hidden />}
        {busy ? 'Making PDF…' : label}
      </button>
      <a href={url} target="_blank" rel="noopener" className="btn"><Eye aria-hidden />View</a>
      {error && <span role="alert" className="w-full text-pay">{error}</span>}
    </>
  );
}
