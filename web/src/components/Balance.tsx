import { formatINR } from '@/lib/gst';

/** Positive = they owe us (to receive, green). Negative = we owe them (to pay, red). */
export function Balance({ paise, stacked }: { paise: number; stacked?: boolean }) {
  if (paise === 0) return <span className="text-muted-foreground">Settled</span>;
  const receive = paise > 0;
  const label = receive ? 'To receive' : 'To pay';
  const amount = formatINR(Math.abs(paise));
  const tone = receive ? 'text-receive' : 'text-pay';
  if (stacked) {
    return (
      <span className={tone}>
        <span className="block font-semibold">{amount}</span>
        <span className="block text-sm">{label}</span>
      </span>
    );
  }
  return <span className={`font-semibold ${tone}`}>{label} {amount}</span>;
}
