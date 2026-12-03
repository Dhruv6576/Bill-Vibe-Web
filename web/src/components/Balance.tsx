'use client';

import { formatINR } from '@/lib/gst';
import { useT } from '@/components/I18n';

/** Positive = they owe us (to receive, green). Negative = we owe them (to pay, red). */
export function Balance({ paise, stacked }: { paise: number; stacked?: boolean }) {
  const t = useT();
  if (paise === 0) return <span className="text-muted-foreground">{t('Settled')}</span>;
  const receive = paise > 0;
  const label = receive ? t('To receive') : t('To pay');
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
