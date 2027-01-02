import { ArrowDownLeft, ArrowDownUp, ArrowLeftRight, ArrowUpRight, Phone, ReceiptText, RefreshCw, Truck } from 'lucide-react';
import { openingDateFor, openingFor } from '@/lib/register';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Balance } from '@/components/Balance';
import { DeleteButton } from '@/components/DeleteButton';
import { StatementShare } from '@/components/StatementShare';
import { PageHeader, Seg } from '@/components/kit';
import { todayIST } from '@/lib/fy';
import { ALL_FROM, type Period, PERIOD_LABEL, PERIODS, periodRange, safePeriod } from '@/lib/period';
import { maybe } from '@/lib/action';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime } from '@/lib/month';
import { getPartyLedger, getShops, type LedgerRow } from '@/lib/queries';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { stateName } from '@/lib/states';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deleteParty } from '../actions';
import { PartyForm } from '../PartyForm';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';

/** Accounting style: Dr = they owe us, Cr = we owe them. */

type Look = { label: string; icon: typeof ReceiptText; tone: string; bar: string; href: (id: string) => string };
const KIND: Record<LedgerRow['kind'] | 'transfer', Look> = {
  invoice: { label: k('Sale invoice'), icon: ReceiptText, tone: 'bg-gold/15 text-gold', bar: 'border-l-gold', href: (id) => `/invoices/${id}` },
  purchase: { label: k('Purchase bill'), icon: Truck, tone: 'bg-warn-soft text-warn', bar: 'border-l-warn', href: (id) => `/purchases/${id}` },
  payment_in: { label: k('Money received'), icon: ArrowDownLeft, tone: 'bg-receive-soft text-receive', bar: 'border-l-receive', href: () => '/payments' },
  payment_out: { label: k('Money paid'), icon: ArrowUpRight, tone: 'bg-pay-soft text-pay', bar: 'border-l-pay', href: () => '/payments' },
  replacement: { label: k('Replacement'), icon: RefreshCw, tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', bar: 'border-l-sky-500', href: () => '/replacements' },
  transfer: { label: k('Party transfer'), icon: ArrowLeftRight, tone: 'bg-hover-2 text-foreground', bar: 'border-l-muted-foreground', href: () => '/payments' },
};
const lookOf = (r: LedgerRow) => (r.ref.startsWith('Transfer ') ? KIND.transfer : KIND[r.kind]);
const refOf = (r: LedgerRow) => (r.ref.startsWith('Transfer ') ? r.ref.slice('Transfer '.length) : r.ref);

/** "1,000.00 Dr" in green (they owe us) or "1,000.00 Cr" in red (we owe them). */
function DrCr({ paise }: { paise: number }) {
  if (paise === 0) return <span className="text-muted-foreground">{formatINR(0)}</span>;
  return (
    <span className={paise > 0 ? 'text-receive' : 'text-pay'}>
      {formatINR(Math.abs(paise))} <span className="text-[0.7rem] font-bold">{paise > 0 ? 'Dr' : 'Cr'}</span>
    </span>
  );
}

export default async function PartyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string; shop?: string; period?: string; from?: string; to?: string }> }) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const oldestFirst = sp.order !== 'new'; // oldest first, like a paper ledger; ?order=new flips it
  const shop = safeShop(sp.shop);
  // Ledger period: this month by default, so a long ledger does not need scrolling. Earlier entries become the opening line.
  const period = safePeriod(sp.period, 'month');
  const { from, to } = periodRange(period, todayIST(), sp);
  const link = (o: { order?: string; shop?: number; period?: Period }) => {
    const p = o.period ?? period;
    const qs = new URLSearchParams({ ...(o.order ? { order: o.order } : {}), ...(o.shop ? { shop: String(o.shop) } : {}),
      ...(p !== 'month' ? { period: p } : {}), ...(p === 'custom' ? { from, to } : {}) }).toString();
    return `/parties/${id}${qs ? `?${qs}` : ''}`;
  };
  const supabase = await createServerSupabase();
  const [partyRow, shops] = await Promise.all([supabase.from('party').select('*').eq('id', id).maybeSingle(), getShops()]);
  const party = maybe(partyRow) as Party | null;
  if (!party) notFound();
  // Each shop has its own opening balance; with no shop chosen, both together.
  const single = shops.length === 1 ? shops[0].id : undefined; // only shop 1 open (app key)
  const opening = openingFor(party, single ?? shop);
  const openingDate = openingDateFor(party, single ?? shop);
  const [rows, shopBal] = await Promise.all([
    getPartyLedger(id, opening, shop),
    supabase.from('party_shop_balance').select('shop_id, balance_paise').eq('party_id', id).then((r) => (r.data ?? []) as { shop_id: number; balance_paise: number }[]),
  ]);
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const balanceIn = (shop: number) => Number(shopBal.find((b) => b.shop_id === shop)?.balance_paise ?? 0);
  const balance = rows.at(-1)?.balance ?? opening;
  const before = rows.filter((r) => r.date < from);
  const inPeriod = rows.filter((r) => r.date >= from && r.date <= to);
  // Start of the period after the party's opening date: the balance carried in from earlier entries.
  const carried = !!openingDate && from > openingDate || before.length > 0;
  const startBal = before.at(-1)?.balance ?? opening;
  const closing = inPeriod.at(-1)?.balance ?? startBal;
  const totalDebit = inPeriod.reduce((s, r) => s + Number(r.debit_paise), 0);
  const totalCredit = inPeriod.reduce((s, r) => s + Number(r.credit_paise), 0);
  const shown = oldestFirst ? inPeriod : [...inPeriod].reverse();
  const startLabel = carried ? t('Balance brought forward') : t('Opening balance');
  const startDate = carried ? from : openingDate;
  const openingRow = (
    <tr key="opening" className="border-l-4 border-l-transparent bg-muted/40">
      <td className="whitespace-nowrap text-muted-foreground">{startDate && formatDate(startDate)}</td><td className="font-medium">{startLabel}</td><td></td><td></td>
      <td className="num text-right font-semibold whitespace-nowrap"><DrCr paise={startBal} /></td>
    </tr>
  );
  const openingCard = (
    <li key="opening-m" className="flex items-center justify-between gap-2 bg-muted/40 px-3 py-2.5">
      <span className="font-medium">{startLabel}{startDate && <span className="block text-sm font-normal text-muted-foreground">{formatDate(startDate)}</span>}</span>
      <span className="num font-semibold"><DrCr paise={startBal} /></span>
    </li>
  );
  const supplierFirst = party.kind === 'supplier';
  const receive = <Link key="in" href={`/payments?new=1&party=${id}&direction=in`} className={`btn ${supplierFirst ? '' : 'btn-primary'}`}><ArrowDownLeft aria-hidden />{t('Receive payment')}</Link>;
  const pay = <Link key="out" href={`/payments?new=1&party=${id}&direction=out`} className={`btn ${supplierFirst ? 'btn-primary' : ''}`}><ArrowUpRight aria-hidden />{t('Pay')}</Link>;

  return (
    <div className="space-y-4">
      <PageHeader title={party.name} back={{ href: '/parties', label: t('Parties') }}
        sub={<span className="flex flex-wrap gap-x-4">
          <span>{party.gstin ? `GSTIN ${party.gstin}` : t('No GSTIN')}</span>
          {party.state_code && <span>{stateName(party.state_code)}</span>}
          {party.nickname && <span>{t('Shown to others as {name}', { name: party.nickname })}</span>}
          {party.phone && <a href={`tel:${party.phone}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Phone className="size-4" aria-hidden />{party.phone}</a>}
        </span>} />

      <section className={`rounded-2xl p-5 ${balance > 0 ? 'bg-receive-soft' : balance < 0 ? 'bg-pay-soft' : 'bg-card border border-border'}`}>
        <div className="text-muted-foreground">{single ? t('Balance') : shop ? t('Balance in this shop') : t('Total balance, both shops')}</div>
        <p className="num mt-1 text-[1.9rem] leading-tight"><Balance paise={balance} /></p>
        {!single && <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {shops.map((s) => (
            <Link key={s.id} href={link({ order: sp.order, shop: shop === s.id ? undefined : s.id })}
              className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${shop === s.id ? 'bg-card ring-2 ring-gold' : 'bg-card/70 hover:bg-card'}`}>
              <ShopTag shop={s} />
              <span className="num font-semibold"><Balance paise={balanceIn(s.id)} /></span>
            </Link>
          ))}
        </div>}
      </section>

      <div className="flex flex-wrap gap-2">
        {supplierFirst ? [pay, receive] : [receive, pay]}
        <Link href={`/payments?transfer=1&from=${id}`} className="btn"><ArrowLeftRight aria-hidden />{t('Pays another party')}</Link>
        {/* Customers get a new invoice, suppliers a new purchase, "both" gets both. */}
        {party.kind !== 'supplier' && <Link href={`/invoices/new?party=${id}`} className="btn"><ReceiptText aria-hidden />{t('New invoice')}</Link>}
        {party.kind !== 'customer' && <Link href={`/purchases/new?party=${id}`} className="btn"><Truck aria-hidden />{t('New purchase')}</Link>}
        {party.kind !== 'supplier' && <Link href={`/payments?replace=1&party=${id}`} className="btn"><RefreshCw aria-hidden />{t('Replacement')}</Link>}
        <StatementShare base={shop ? `/api/pdf/statement/${id}?shop=${shop}` : `/api/pdf/statement/${id}`} filename={`Statement-${party.name.replace(/[^\w-]+/g, '_')}.pdf`} label={t('Share statement')} initial={period} range={{ from, to }} key={`${period}:${from}:${to}`} />
      </div>
      {!single && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>{shop ? t('Showing one shop only. The statement shows this shop too.') : t('Showing both shops. Choose one shop:')}</span>
        <ShopFilter shops={shops} current={shop} href={(s) => link({ order: sp.order, shop: safeShop(s) })} />
      </div>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">{t('Ledger')}</h2>
          <Link href={link({ order: oldestFirst ? 'new' : undefined, shop })} className="btn">
            <ArrowDownUp aria-hidden />{oldestFirst ? t('Oldest first') : t('Newest first')}
          </Link>
        </div>
        <div className="overflow-x-auto"><Seg items={PERIODS.filter((x) => x !== 'custom').map((x) => ({ href: link({ order: sp.order, shop, period: x }), label: t(PERIOD_LABEL[x]), active: x === period }))} /></div>
        <form className="flex flex-wrap items-end gap-2" action={`/parties/${id}`}>
          <input type="hidden" name="period" value="custom" />
          {sp.order && <input type="hidden" name="order" value={sp.order} />}
          {shop && <input type="hidden" name="shop" value={shop} />}
          <label className="field"><span>{t('From')}</span><input type="date" name="from" defaultValue={from === ALL_FROM ? '' : from} /></label>
          <label className="field"><span>{t('To')}</span><input type="date" name="to" defaultValue={to} /></label>
          <button className={`btn ${period === 'custom' ? 'btn-primary' : ''}`}>{t('Custom dates')}</button>
          <span className="pb-3 text-sm text-muted-foreground">{from === ALL_FROM ? t('All time') : `${formatDate(from)} – ${formatDate(to)}`} · {t('{n} entries', { n: inPeriod.length })}</span>
        </form>

        <div className="grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-xl border bg-card px-3 py-2">
            <div className="text-xs text-muted-foreground">{t('Debit total')}</div>
            <div className="num font-semibold">{formatINR(totalDebit)}</div>
            <div className="text-[0.7rem] text-muted-foreground">your bills to them, money you paid</div>
          </div>
          <div className="rounded-xl border bg-card px-3 py-2">
            <div className="text-xs text-muted-foreground">{t('Credit total')}</div>
            <div className="num font-semibold">{formatINR(totalCredit)}</div>
            <div className="text-[0.7rem] text-muted-foreground">their bills, money you got</div>
          </div>
          <div className={`rounded-xl px-3 py-2 ${closing > 0 ? 'bg-receive-soft' : closing < 0 ? 'bg-pay-soft' : 'border bg-card'}`}>
            <div className="text-xs text-muted-foreground">{t('Closing balance')}</div>
            <div className="num font-semibold"><DrCr paise={closing} /></div>
            <div className="text-[0.7rem] text-muted-foreground">{closing > 0 ? 'they owe you' : closing < 0 ? 'you owe them' : 'settled'}</div>
          </div>
        </div>

        {/* Phones: one card per entry (the 5-column table does not fit). */}
        <ul className="rows md:hidden">
          {oldestFirst && openingCard}
          {shown.map((r) => {
            const look = lookOf(r);
            const Icon = look.icon;
            const debit = Number(r.debit_paise);
            const credit = Number(r.credit_paise);
            return (
              <li key={`m-${r.kind}-${r.source_id}`} className={`border-l-4 ${look.bar}`}>
                <Link href={look.href(r.source_id)} className="flex items-start gap-2 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${look.tone}`}><Icon className="size-3.5" aria-hidden />{t(look.label)}</span>
                      <ShopTag shop={shopById.get(r.shop_id)} className="text-[0.68rem]" />
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{[refOf(r), `${formatDate(r.date)}, ${formatTime(r.created_at)}`].filter(Boolean).join(' · ')}</span>
                    {r.items && <span className="mt-0.5 block line-clamp-2 text-xs text-muted-foreground">{r.items}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`num block font-semibold ${debit ? 'text-receive' : 'text-pay'}`}>{debit ? `+${formatINR(debit)}` : `−${formatINR(credit)}`}</span>
                    <span className="num block text-xs text-muted-foreground">{t('Balance')} <DrCr paise={r.balance} /></span>
                  </span>
                </Link>
              </li>
            );
          })}
          {!oldestFirst && openingCard}
        </ul>
        <div className="hidden overflow-x-auto rounded-[20px] border bg-card md:block">
          <table className="table min-w-[640px]">
            <thead><tr><th>{t('Date')}</th><th>{t('Entry')}</th><th className="text-right">{t('Debit')}</th><th className="text-right">{t('Credit')}</th><th className="text-right">{t('Balance')}</th></tr></thead>
            <tbody>
              {oldestFirst && openingRow}
              {shown.map((r) => {
                const look = lookOf(r);
                const Icon = look.icon;
                return (
                  <tr key={`${r.kind}-${r.source_id}`} className={`border-l-4 ${look.bar}`}>
                    <td className="whitespace-nowrap text-muted-foreground">{formatDate(r.date)}<div className="text-xs">{formatTime(r.created_at)}</div></td>
                    <td>
                      <Link href={look.href(r.source_id)} className="inline-flex items-center gap-2 hover:underline">
                        <ShopTag shop={shopById.get(r.shop_id)} className="text-[0.68rem]" />
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${look.tone}`}><Icon className="size-3.5" aria-hidden />{t(look.label)}</span>
                        <span className="text-muted-foreground">{refOf(r)}</span>
                      </Link>
                      {r.items && <div className="mt-1 line-clamp-2 max-w-xl text-xs text-muted-foreground">{r.items}</div>}
                    </td>
                    <td className="num text-right font-medium">{Number(r.debit_paise) ? formatINR(Number(r.debit_paise)) : ''}</td>
                    <td className="num text-right font-medium">{Number(r.credit_paise) ? formatINR(Number(r.credit_paise)) : ''}</td>
                    <td className="num text-right font-semibold whitespace-nowrap"><DrCr paise={r.balance} /></td>
                  </tr>
                );
              })}
              {!oldestFirst && openingRow}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-receive">{t('Dr')}</span> = they owe you. <span className="font-semibold text-pay">{t('Cr')}</span> = you owe them.
          Debit adds to what they owe (your bill to them, money you paid them). Credit takes away (their bill to you, money you got from them).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t('Party details')}</h2>
        <PartyForm party={party} shops={shops} />
        <DeleteButton action={deleteParty} id={party.id} label={t('Delete party')} redirectTo="/parties" />
      </section>
    </div>
  );
}
