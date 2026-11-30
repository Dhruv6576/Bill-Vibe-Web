import { formatINR } from '@/lib/gst';

/** Positive = they owe us (to receive, green). Negative = we owe them (to pay, red). */
export function Balance({ paise }: { paise: number }) {
  if (paise === 0) return <span className="text-slate-500">Settled</span>;
  return paise > 0
    ? <span className="font-semibold text-green-700">To receive {formatINR(paise)}</span>
    : <span className="font-semibold text-red-700">To pay {formatINR(-paise)}</span>;
}
