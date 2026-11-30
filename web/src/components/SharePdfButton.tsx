'use client';

import { useState } from 'react';
import { toSaveError } from '@/lib/save';

/** On phones: opens the share sheet (WhatsApp) with the PDF file. Elsewhere: downloads it. */
export function SharePdfButton({ url, filename, label = 'Share PDF' }: { url: string; filename: string; label?: string }) {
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
        await navigator.share({ files: [file], title: filename });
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
      <button type="button" className="btn btn-primary" onClick={share} disabled={busy}>{busy ? 'Making PDF…' : label}</button>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </>
  );
}
