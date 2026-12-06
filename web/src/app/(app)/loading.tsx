/** Shown instantly on every tap while the page data loads. */
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-48" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" />
      </div>
      <div className="space-y-px overflow-hidden rounded-xl">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-16 rounded-none" />)}
      </div>
    </div>
  );
}
