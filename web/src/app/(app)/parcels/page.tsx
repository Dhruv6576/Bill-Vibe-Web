import { Check, PackageCheck, PackagePlus, Truck, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { Empty, PageHeader } from '@/components/kit';
import { safeShop } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { getT } from '@/lib/i18n/server';
import { addDays, daysBetween, dueWords } from '@/lib/incoming';
import { formatDate } from '@/lib/month';
import { getShops } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { markParcelArrived, unmarkParcelArrived } from '../purchases/actions';

type Row = {
  id: string; position: number; expected_date: string; arrived_on: string | null;
  purchase: { id: string; supplier_bill_no: string | null; party: { name: string }; all: { deleted_at: string | null }[] };
};

const utc = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });

/** Calendar tile: month band, day number, weekday. Red band when late, gold otherwise. */
function DateTile({ date, late }: { date: string; late: boolean }) {
  return (
    <div className="w-12 shrink-0 overflow-hidden rounded-xl border text-center leading-none shadow-sm sm:w-14">
      <div className={`py-1 text-[10px] font-bold tracking-wide uppercase ${late ? 'bg-pay text-white' : 'bg-[linear-gradient(180deg,var(--gold-1),var(--gold-2))] text-[#141311]'}`}>
        {utc(date, { month: 'short' })}
      </div>
      <div className="bg-card pt-1.5 text-lg font-bold tabular-nums sm:text-xl">{utc(date, { day: 'numeric' })}</div>
      <div className="bg-card pb-1.5 text-[10px] font-medium text-muted-foreground uppercase">{utc(date, { weekday: 'short' })}</div>
    </div>
  );
}

// Parcels on the way from suppliers, grouped by the day they should come, and the ones that came in the last 30 days.
export default async function ParcelsPage({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  const t = await getT();
  const shop = safeShop((await searchParams).shop);
  const today = todayIST();
  const supabase = await createServerSupabase();
  const base = () => {
    const q = supabase.from('purchase_parcel')
      .select('id, position, expected_date, arrived_on, purchase:purchase_id!inner(id, supplier_bill_no, party:party_id(name), all:purchase_parcel(deleted_at))')
      .is('deleted_at', null).is('purchase.deleted_at', null);
    return shop ? q.eq('purchase.shop_id', shop) : q;
  };
  const [shops, coming, arrived] = await Promise.all([
    getShops(),
    base().is('arrived_on', null).order('expected_date').order('position').then((r) => must(r as never) as Row[]),
    base().gte('arrived_on', addDays(today, -30)).order('arrived_on', { ascending: false }).limit(50).then((r) => must(r as never) as Row[]),
  ]);

  const groups = [...coming.reduce((m, r) => m.set(r.expected_date, [...(m.get(r.expected_date) ?? []), r]), new Map<string, Row[]>())];
  const days = (r: Row) => daysBetween(today, r.expected_date);
  const stats = [
    { label: t('Late'), n: coming.filter((r) => days(r) < 0).length, tone: 'text-pay', ring: 'border-pay/40' },
    { label: t('Today'), n: coming.filter((r) => days(r) === 0).length, tone: 'text-warn', ring: 'border-warn/40' },
    { label: t('Next 7 days'), n: coming.filter((r) => days(r) > 0 && days(r) <= 7).length, tone: 'text-gold', ring: '' },
    { label: t('Arrived, 30 days'), n: arrived.length, tone: 'text-receive', ring: '' },
  ];
  const what = (r: Row) => {
    const total = r.purchase.all.filter((p) => !p.deleted_at).length;
    return [total > 1 ? t('Parcel {n} of {total}', { n: r.position, total }) : t('1 parcel'),
      r.purchase.supplier_bill_no && `${t('bill')} ${r.purchase.supplier_bill_no}`].filter(Boolean).join(' · ');
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('Parcels')} sub={t('Tick each parcel when it arrives.')} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ShopFilter shops={shops} current={shop} href={(s) => (s ? `/parcels?shop=${s}` : '/parcels')} />
        <Link href="/purchases/new" className="btn"><PackagePlus className="size-4" aria-hidden />{t('New purchase')}</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`rounded-2xl border bg-card px-4 py-3 ${s.n > 0 ? s.ring : ''}`}>
            <div className="text-sm text-muted-foreground">{s.label}</div>
            <div className={`num text-2xl font-semibold ${s.n > 0 ? s.tone : 'text-muted-foreground'}`}>{s.n}</div>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="section-title flex items-center gap-2"><Truck className="size-4 text-gold" aria-hidden />{t('Parcels on the way')} <span className="text-muted-foreground">({coming.length})</span></h2>
        {coming.length === 0 ? (
          <Empty action={<Link href="/purchases/new" className="btn btn-primary"><PackagePlus className="size-4" aria-hidden />{t('New purchase')}</Link>}>
            {t('No parcels on the way. Add them when you save a purchase.')}
          </Empty>
        ) : (
          <ol className="space-y-3">
            {groups.map(([date, rows]) => {
              const due = dueWords(today, date);
              return (
                <li key={date} className={`flex gap-3 rounded-2xl border bg-card p-3 sm:gap-4 sm:p-4 ${due.late ? 'border-pay/40' : due.n === 0 ? 'border-warn/40' : ''}`}>
                  <DateTile date={date} late={due.late} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`chip ${due.late ? 'bg-pay-soft text-pay' : due.n === 0 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{t(due.text, { n: due.n })}</span>
                      <span className="text-sm text-muted-foreground">{formatDate(date)}</span>
                    </div>
                    <ul className="divide-y divide-border">
                      {rows.map((r) => (
                        <li key={r.id} className="flex flex-col gap-2 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3">
                          <Link href={`/purchases/${r.purchase.id}`} className="min-w-0 flex-1 hover:underline">
                            <span className="block truncate font-semibold">{r.purchase.party.name}</span>
                            <span className="block text-sm text-muted-foreground">{what(r)}</span>
                          </Link>
                          <div className="[&>button]:w-full sm:[&>button]:w-auto">
                            <ActionButton action={markParcelArrived} id={r.id} label={t('Arrived')} icon={<Check className="size-4" />} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {arrived.length > 0 && (
        <details className="group rounded-2xl border bg-card">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold">
            <PackageCheck className="size-4 text-receive" aria-hidden />{t('Arrived in the last 30 days')}
            <span className="text-muted-foreground">({arrived.length})</span>
            <span className="ml-auto text-sm font-normal text-muted-foreground group-open:hidden">{t('Show')}</span>
            <span className="ml-auto hidden text-sm font-normal text-muted-foreground group-open:inline">{t('Hide')}</span>
          </summary>
          <ul className="divide-y divide-border border-t">
            {arrived.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <Check className="size-4 shrink-0 text-receive" aria-hidden />
                <Link href={`/purchases/${r.purchase.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate font-medium">{r.purchase.party.name}</span>
                  <span className="block text-sm text-muted-foreground">{what(r)} · {t('Arrived on {date}', { date: formatDate(r.arrived_on) })}</span>
                </Link>
                <ActionButton action={unmarkParcelArrived} id={r.id} label={t('Not yet')} quiet icon={<Undo2 className="size-4" />} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
