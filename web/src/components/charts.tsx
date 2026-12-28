import Link from 'next/link';
import { donutSegments, niceMax, shortINR } from '@/lib/dashboard';
import { formatINR } from '@/lib/gst';

/** Chart colours, from the reference palette (gold first: it marks the most important series). */
export const CHART_COLORS = ['#C9A465', '#7BC596', '#8AA3C9', '#E0BD7E', '#B48EAD', '#9C958A'];

/** Panel with a title row, like the reference dashboard cards. */
export function Panel({ title, sub, action, children, className = '' }: {
  title: string; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-[20px] border bg-card px-5 pt-4 pb-4 ${className}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[0.95rem] font-semibold tracking-tight">{title}</h3>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action}
      </header>
      <div className="mt-3 flex flex-1 flex-col">{children}</div>
    </section>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: i.color }} />{i.label}</li>
      ))}
    </ul>
  );
}

/** Grouped column chart (money per month). Hover a column for exact figures. */
export function ColumnChart({ labels, series, format = formatINR, axis = shortINR, floor = 1000000 }: {
  labels: string[]; series: { name: string; color: string; values: number[] }[];
  /** Defaults are money in paise; pass both (and a small floor) for counts. */
  format?: (v: number) => string; axis?: (v: number) => string; floor?: number;
}) {
  const W = 720, H = 250, L = 52, B = 28, T = 10;
  // Empty chart still gets a readable axis (₹0 to ₹10K).
  const max = niceMax(Math.max(floor, ...series.flatMap((s) => s.values)));
  const plotH = H - B - T;
  const slot = (W - L) / labels.length;
  const barW = Math.min(30, (slot * 0.62) / series.length);
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly chart" className="block h-auto w-full overflow-visible">
      <g className="text-muted-foreground">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={t === 0 ? 0.35 : 0.12} />
            <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="currentColor">{axis(t)}</text>
          </g>
        ))}
      </g>
      {labels.map((label, i) => {
        const cx = L + slot * i + slot / 2;
        const x0 = cx - (barW * series.length + 4 * (series.length - 1)) / 2;
        return (
          <g key={label} className="group">
            <rect x={L + slot * i} y={T} width={slot} height={plotH} fill="currentColor" className="text-foreground opacity-0 transition-opacity group-hover:opacity-[0.04]" />
            <g className="anim-grow-y">
              {series.map((s, si) => {
                const v = s.values[i];
                const top = y(v);
                return (
                  <rect key={s.name} x={x0 + si * (barW + 4)} y={top} width={barW} height={Math.max(0, T + plotH - top)} rx={5} fill={s.color}>
                    <title>{`${s.name}, ${label}: ${format(v)}`}</title>
                  </rect>
                );
              })}
            </g>
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" className="text-muted-foreground">{label}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Donut with a centre figure and a clickable key list beside it. */
export function Donut({ items, centerLabel, centerValue, format = formatINR, empty = 'Nothing to show yet.' }: {
  items: { label: string; value: number; color: string; href?: string }[];
  centerLabel: string; centerValue: string; format?: (v: number) => string; empty?: string;
}) {
  const shown = items.filter((i) => i.value > 0);
  const segs = donutSegments(shown.map((i) => i.value));
  return (
    <div className="grid flex-1 items-center gap-6 sm:grid-cols-[168px_minmax(0,1fr)]">
      <div className="relative mx-auto size-[168px]">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90 overflow-visible" role="img" aria-label={centerLabel}>
          <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" strokeWidth="12" className="text-foreground opacity-[0.07]" />
          {segs.map((s, i) => (
            <circle key={shown[i].label} cx="60" cy="60" r="50" fill="none" stroke={shown[i].color} strokeWidth="12" pathLength={100}
              strokeDasharray={`${s.length} ${100 - s.length}`} strokeDashoffset={-s.start} className="anim-draw transition-[stroke-width] hover:[stroke-width:15]">
              <title>{`${shown[i].label}: ${format(shown[i].value)} (${s.pct}%)`}</title>
            </circle>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-[0.7rem] font-medium text-muted-foreground">{centerLabel}</span>
          <span className="num mt-1 text-xl font-bold tracking-tight">{centerValue}</span>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid gap-0.5">
          {shown.map((i, n) => {
            const body = (
              <>
                <i className="size-3 rounded-[4px]" style={{ background: i.color }} />
                <span className="truncate text-sm font-semibold">{i.label}</span>
                <span className="num text-sm font-semibold">{format(i.value)}</span>
                <span className="num w-10 text-right text-xs text-muted-foreground">{segs[n]?.pct}%</span>
              </>
            );
            const cls = '-mx-2 grid grid-cols-[12px_minmax(0,1fr)_auto_40px] items-center gap-2.5 rounded-lg px-2 py-2';
            return <li key={i.label}>{i.href ? <Link href={i.href} className={`${cls} hover:bg-hover`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
          })}
        </ul>
      )}
    </div>
  );
}

/** Ranked horizontal bars; the first one is gold. */
export function RankBars({ items, format = formatINR, empty }: {
  items: { label: string; value: number; href?: string; sub?: string }[]; format?: (v: number) => string; empty: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="grid gap-1">
      {items.map((i, n) => {
        const body = (
          <>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{i.label}</span>
              {i.sub && <span className="block truncate text-xs text-muted-foreground">{i.sub}</span>}
            </span>
            <span className="h-3 overflow-hidden rounded-full bg-hover-2">
              <span className="anim-grow-x block h-full rounded-full" style={{
                width: `${Math.max(3, (i.value / max) * 100)}%`, animationDelay: `${n * 60}ms`,
                background: n === 0 ? 'linear-gradient(90deg, #B8904F, #E2C58C)' : 'rgba(201, 164, 101, .38)',
              }} />
            </span>
            <span className={`num text-right text-sm font-semibold ${n === 0 ? 'text-gold' : ''}`}>{format(i.value)}</span>
          </>
        );
        const cls = '-mx-2.5 grid grid-cols-[minmax(0,170px)_minmax(0,1fr)_minmax(0,110px)] items-center gap-4 rounded-xl px-2.5 py-2';
        return <li key={i.label}>{i.href ? <Link href={i.href} className={`${cls} hover:bg-hover`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
      })}
    </ol>
  );
}

/** The KPI strip: several big numbers in one rounded band. */
export function KpiStrip({ items }: { items: { label: string; value: string; help?: string; tone?: 'gold' | 'gain' | 'loss'; href?: string }[] }) {
  return (
    <div className="anim-rise grid grid-cols-2 gap-x-4 gap-y-4 rounded-[20px] border bg-gradient-to-b from-card to-[#FBF8F2] px-4 py-4 sm:gap-x-6 sm:px-6 lg:grid-cols-4 dark:to-card">
      {items.map((k, i) => {
        const body = (
          <>
            <span className={`text-[0.82rem] font-semibold ${k.tone === 'gain' ? 'text-receive' : k.tone === 'loss' ? 'text-pay' : 'text-muted-foreground'}`}>{k.label}</span>
            <span className={`kpi-num mt-1 block text-[clamp(1.25rem,5.5vw,2.1rem)] sm:mt-2 ${k.tone ? `is-${k.tone}` : ''}`}>{k.value}</span>
            {k.help && <span className="mt-1 block text-[11px] leading-snug text-muted-foreground sm:mt-1.5 sm:text-xs">{k.help}</span>}
          </>
        );
        return (
          <div key={k.label} className={`min-w-0 ${i > 0 ? 'lg:border-l lg:pl-6' : ''}`}>
            {k.href ? <Link href={k.href} className="block rounded-lg transition-opacity hover:opacity-85">{body}</Link> : body}
          </div>
        );
      })}
    </div>
  );
}
