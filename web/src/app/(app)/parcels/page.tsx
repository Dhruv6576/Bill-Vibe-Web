import { Check, Package, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { ActionButton } from '@/components/ActionButton';
import { PageHeader } from '@/components/kit';
import { safeShop } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { getT } from '@/lib/i18n/server';
import { addDays, dueWords } from '@/lib/incoming';
import { formatDate } from '@/lib/month';
import { getShops } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { markParcelArrived, unmarkParcelArrived } from '../purchases/actions';

type Row = {
  id: string; position: number; expected_date: string; arrived_on: string | null;
  purchase: { id: string; supplier_bill_no: string | null; party: { name: string }; all: { deleted_at: string | null }[] };
};

// Parcels on the way from suppliers, soonest first, and the ones that came in the last 30 days.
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

  const line = (r: Row) => {
    const total = r.purchase.all.filter((p) => !p.deleted_at).length;
    return (
      <Link href={`/purchases/${r.purchase.id}`} className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{r.purchase.party.name}</span>
        <span className="text-sm text-muted-foreground">
          {total > 1 ? t('Parcel {n} of {total}', { n: r.position, total }) : t('1 parcel')}
          {r.purchase.supplier_bill_no ? `, ${t('bill')} ${r.purchase.supplier_bill_no}` : ''}
          {', '}{r.arrived_on ? t('Arrived on {date}', { date: formatDate(r.arrived_on) }) : formatDate(r.expected_date)}
        </span>
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('Parcels')} sub={t('Tick each parcel when it arrives.')} />
      <ShopFilter shops={shops} current={shop} href={(s) => (s ? `/parcels?shop=${s}` : '/parcels')} />

      <section className="space-y-3">
        <h2 className="section-title">{t('Parcels on the way')} ({coming.length})</h2>
        {coming.length === 0 ? (
          <div className="card text-muted-foreground">
            {t('No parcels on the way. Add them when you save a purchase.')}{' '}
            <Link href="/purchases/new" className="font-medium text-primary underline">{t('New purchase')}</Link>
          </div>
        ) : (
          <div className="card rows">
            {coming.map((r) => {
              const due = dueWords(today, r.expected_date);
              return (
                <div key={r.id} className="row">
                  <Package className="size-5 shrink-0 text-gold" aria-hidden />
                  {line(r)}
                  <span className={`chip ${due.late ? 'bg-pay-soft text-pay' : due.n === 0 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{t(due.text, { n: due.n })}</span>
                  <ActionButton action={markParcelArrived} id={r.id} label={t('Arrived')} icon={<Check className="size-4" />} />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {arrived.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">{t('Arrived in the last 30 days')}</h2>
          <div className="card rows">
            {arrived.map((r) => (
              <div key={r.id} className="row">
                <Check className="size-5 shrink-0 text-receive" aria-hidden />
                {line(r)}
                <ActionButton action={unmarkParcelArrived} id={r.id} label={t('Not yet')} quiet icon={<Undo2 className="size-4" />} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
