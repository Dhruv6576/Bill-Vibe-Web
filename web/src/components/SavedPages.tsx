'use client';

import { useEffect } from 'react';

const CACHE = 'munim-pages-v1'; // public/sw.js
const CLEANED = 'munim-one-shop';

/**
 * Page copies kept for offline use open with the offline PIN, which cannot ask for a tap. So with the app key on,
 * a page showing both shops is not kept, and a device drops its older copies the first time it opens shop 1 only.
 */
export function SavedPages({ mode }: { mode: 'off' | 'both' | 'one' }) {
  useEffect(() => {
    const run = async () => {
      if (mode === 'off') localStorage.removeItem(CLEANED);
      else if (mode === 'both') { await (await caches.open(CACHE)).delete(location.href); }
      else if (!localStorage.getItem(CLEANED)) { await caches.delete(CACHE); localStorage.setItem(CLEANED, '1'); }
    };
    run().catch(() => {}); // storage blocked: nothing was kept either
  }, [mode]);
  return null;
}
