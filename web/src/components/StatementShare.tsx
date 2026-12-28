'use client';

import { useState } from 'react';
import { useT } from '@/components/I18n';
import { SharePdfButton } from '@/components/SharePdfButton';
import { todayIST } from '@/lib/fy';
import { type Period, PERIOD_LABEL, PERIODS, periodRange } from '@/lib/period';

/** Share statement with a chosen period: month, quarter, FY, all time or custom dates. */
export function StatementShare({ base, filename, label, initial = 'fy', range }: { base: string; filename: string; label: string; initial?: Period; range?: { from: string; to: string } }) {
  const t = useT();
  const today = todayIST();
  const [period, setPeriod] = useState<Period>(initial);
  const [custom, setCustom] = useState(() => range ?? periodRange('fy', today));
  const { from, to } = periodRange(period, today, custom);
  const url = `${base}${base.includes('?') ? '&' : '?'}from=${from}&to=${to}`;
  return (
    <div className="flex w-full flex-wrap items-end gap-2">
      <label className="field">
        <span>{t('Statement period')}</span>
        <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
          {PERIODS.map((p) => <option key={p} value={p}>{t(PERIOD_LABEL[p])}</option>)}
        </select>
      </label>
      {period === 'custom' && <>
        <label className="field"><span>{t('From')}</span><input type="date" value={custom.from} max={today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
        <label className="field"><span>{t('To')}</span><input type="date" value={custom.to} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
      </>}
      <SharePdfButton url={url} filename={filename.replace(/\.pdf$/, `-${from}-to-${to}.pdf`)} label={label} />
    </div>
  );
}
