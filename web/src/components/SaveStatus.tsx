import type { SaveState } from '@/lib/save';

/** Always-visible save feedback. On error the form keeps its values and offers Retry. */
export function SaveStatus({ state, error, onRetry }: { state: SaveState; error?: string; onRetry?: () => void }) {
  if (state === 'idle') return null;
  if (state === 'saving') return <p role="status" className="text-slate-600">Saving…</p>;
  if (state === 'saved') return <p role="status" className="font-semibold text-green-700">Saved ✓</p>;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-red-600 bg-red-50 p-3 text-red-800">
      <span className="font-semibold">Not saved.</span>
      <span>{error}</span>
      {onRetry && (
        <button type="button" className="btn btn-danger" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
