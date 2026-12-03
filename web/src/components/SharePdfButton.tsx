'use client';

import { Eye, LoaderCircle, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toSaveError } from '@/lib/save';
import { useT } from '@/components/I18n';

const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare;

/**
 * Phones: the share sheet opens with the PDF file attached (pick WhatsApp).
 * Computers: the PDF downloads and WhatsApp opens on the party's chat with the message typed; drag the PDF in.
 * The PDF is fetched before the tap on phones, because the browser only allows sharing right after a tap.
 */
export function SharePdfButton({ url, filename, label = 'Share PDF', text, wa }: { url: string; filename: string; label?: string; text?: string; wa?: string | null }) {
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isPhone()) return;
    let live = true;
    fetch(url).then(async (res) => {
      if (live && res.ok) setFile(new File([await res.blob()], filename, { type: 'application/pdf' }));
    }).catch(() => {});
    return () => { live = false; };
  }, [url, filename]);

  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const share = async () => {
    setError('');
    setNote('');
    if (!isPhone()) {
      if (wa) window.open(wa, '_blank', 'noopener');
      download();
      setNote(wa ? t('PDF downloaded. Drag it into the WhatsApp chat that just opened.') : t('PDF downloaded.'));
      return;
    }
    // WhatsApp drops the file when text comes with it, so share the PDF alone and put the message on the clipboard.
    const copied = text ? navigator.clipboard?.writeText(text).then(() => true, () => false) : Promise.resolve(false);
    setBusy(true);
    try {
      let f = file;
      if (!f) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Could not make the PDF (${res.status})`);
        f = new File([await res.blob()], filename, { type: 'application/pdf' });
        setFile(f);
      }
      if (await copied) setNote(t('Message copied. In WhatsApp, long-press the caption box and Paste.'));
      if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] });
      else download();
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'NotAllowedError') setError(t('Tap the button again to share.'));
      else if (name !== 'AbortError') setError(toSaveError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={share} disabled={busy}>
        {busy ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Share2 aria-hidden />}
        {busy ? t('Making PDF…') : label}
      </button>
      <a href={url} target="_blank" rel="noopener" className="btn"><Eye aria-hidden />{t('View')}</a>
      {note && <span role="status" className="w-full text-sm text-muted-foreground">{note}</span>}
      {error && <span role="alert" className="w-full text-pay">{error}</span>}
    </>
  );
}
