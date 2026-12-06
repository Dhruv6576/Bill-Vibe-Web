'use client';

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { type SaveResult, type SaveState, toSaveError } from './save';

/** Wrap a server action so the UI always knows: saving, saved, or not saved (with reason). */
export function useSave<A, T>(action: (a: A) => Promise<SaveResult<T>>) {
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string>();
  const inFlight = useRef<Promise<SaveResult<T>> | null>(null);
  const last = useRef<{ a: A } | null>(null);

  const run = useCallback(
    (a: A): Promise<SaveResult<T>> => {
      if (inFlight.current) return inFlight.current;
      last.current = { a };
      setState('saving');
      setError(undefined);
      const p = action(a)
        .catch((e): SaveResult<T> => ({ ok: false, error: toSaveError(e) }))
        .then((r) => {
          const out: SaveResult<T> = r.ok ? r : { ok: false, error: toSaveError({ message: r.error }) };
          setState(out.ok ? 'saved' : 'error');
          if (!out.ok) setError(out.error);
          // Pop-up notice as well as the inline status, so the result is seen even after scrolling.
          const queued = out.ok && !!(out.data as { queued?: boolean } | null)?.queued;
          if (queued) toast.success('Saved on this phone. It uploads by itself when the internet is back.');
          else if (out.ok) toast.success('Saved'); else toast.error(`Not saved: ${out.error}`);
          return out;
        })
        .finally(() => { inFlight.current = null; });
      inFlight.current = p;
      return p;
    },
    [action],
  );

  /** Re-run with the last input (for the Retry button). */
  const retry = useCallback(() => (last.current ? run(last.current.a) : Promise.resolve(null)), [run]);

  return { state, error, run, retry };
}
