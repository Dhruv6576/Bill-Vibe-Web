'use client';

import { useCallback, useRef, useState } from 'react';
import { type SaveResult, type SaveState, toSaveError } from './save';

/** Wrap a server action so the UI always knows: saving, saved, or not saved (with reason). */
export function useSave<A, T>(action: (a: A) => Promise<SaveResult<T>>) {
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string>();
  const inFlight = useRef<Promise<SaveResult<T>> | null>(null);

  const run = useCallback(
    (a: A): Promise<SaveResult<T>> => {
      if (inFlight.current) return inFlight.current;
      setState('saving');
      setError(undefined);
      const p = action(a)
        .catch((e): SaveResult<T> => ({ ok: false, error: toSaveError(e) }))
        .then((r) => {
          const out: SaveResult<T> = r.ok ? r : { ok: false, error: toSaveError({ message: r.error }) };
          setState(out.ok ? 'saved' : 'error');
          if (!out.ok) setError(out.error);
          return out;
        })
        .finally(() => { inFlight.current = null; });
      inFlight.current = p;
      return p;
    },
    [action],
  );

  return { state, error, run };
}
