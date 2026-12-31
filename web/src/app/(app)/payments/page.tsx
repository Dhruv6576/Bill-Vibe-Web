import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CircleCheck, MessageCircle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ReplacementForm, type ReplacementEdit } from '@/components/ReplacementForm';
import Link from 'next/link';
import { OutboxList } from '@/components/Offline';
import { ActionButton } from '@/components/ActionButton';
import { PaymentForm, TransferForm } from '@/components/MoneyForms';
import { Empty, Meta, MonthNav, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { todayIST } from '@/lib/fy';
import { formatINR } from '@/lib/gst';
import { formatDate, formatTime, monthRange, safeMonth } from '@/lib/month';
import { getLastRates, getShops, proofCounts, withBalances } from '@/lib/queries';
import { ProofButton } from '@/components/ProofButton';
import { getT } from '@/lib/i18n/server';
import { k } from '@/lib/i18n';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { type LedgerLite, oldestUnpaid } from '@/lib/allocation';
import type { PartyDues } from '@/components/MoneyForms';
import { paymentMessage, waLink } from '@/lib/receipt';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { deletePayment } from './actions';

type Search = Promise<{ receipt?: string; month?: string; new?: string; transfer?: string; replace?: string; edit?: string; from?: string; party?: string; direction?: string; invoice?: string; purchase?: string; shop?: string }>;
type Row = { id: string; shop_id: number; created_at: string; date: string; direction: 'in' | 'out'; mode: string; amount_paise: number; reference: string | null; note: string | null; transfer_id: string | null; party: { id: string; name: string; phone: string | null } };
const COLS = 'id, shop_id, created_at, date, direction, mode, amount_paise, reference, note, transfer_id, party:party_id!inner(id, name, phone)';

const MODE: Record<string, string> = { cash: k('Cash'), upi: 'UPI', bank: k('Bank'), cheque: k('Cheque'), transfer: k('Party transfer') };

export default async function PaymentsPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const t = await getT();
  const month = safeMonth(params.month, todayIST().slice(0, 7));
  const { from, to } = monthRange(month);
  const shop = safeShop(params.shop && !params.new ? params.shop : undefined);
  const supabase = await createServerSupabase();
  let query = supabase.from('payment').select(COLS).is('deleted_at', null).gte('date', from).lt('date', to);
  if (shop) query = query.eq('shop_id', shop);
  const [rows, parties, shops, dues, products, lastRates, editing] = await Promise.all([
    query.order('date', { ascending: false }).order('created_at', { ascending: false }).then((r) => must(r) as unknown as Row[]),
    params.new || params.transfer || params.replace ? supabase.from('party').select('*').is('deleted_at', null).order('name').then((r) => withBalances(must(r) as Party[])) : Promise.resolve([] as Party[]),
    getShops(),
    params.new ? partyDues(supabase) : Promise.resolve({} as PartyDues),
    params.replace ? supabase.from('item').select('id, name, unit, sale_rate_paise').is('deleted_at', null).eq('kind', 'product').order('name').then((r) => must(r) as { id: string; name: string; unit: string; sale_rate_paise: number }[]) : Promise.resolve([]),
    params.replace ? getLastRates('invoice') : Promise.resolve({}),
    params.replace && params.edit ? supabase.from('replacement').select('id, party_id, shop_id, date, amount_paise, note, lines').eq('id', params.edit).is('deleted_at', null).maybeSingle().then((r) => must(r) as ReplacementEdit | null) : Promise.resolve(null),
  ]);
  const proofs = await proofCounts('payment', rows.map((r) => r.id));
  const shopById = new Map(shops.map((s) => [s.id, s]));
  // Cash and bank only: a party transfer never touches our money.
  const sum = (d: 'in' | 'out') => rows.filter((r) => r.direction === d && !r.transfer_id).reduce((s, r) => s + Number(r.amount_paise), 0);
  const transfers = rows.filter((r) => r.transfer_id && r.direction === 'out').reduce((s, r) => s + Number(r.amount_paise), 0);
  // Show each transfer once: the 'out' row, with the payer taken from its 'in' twin.
  const payer = new Map(rows.filter((r) => r.transfer_id && r.direction === 'in').map((r) => [r.transfer_id, r.party]));
  const list = rows.filter((r) => !(r.transfer_id && r.direction === 'in'));
  const adding = params.new || params.transfer || params.replace;

  // WhatsApp message per payment: opens the owner's WhatsApp with the text ready; they tap Send.
  // A payment split between both shops is two rows; the receipt shows them as one.
  const savedRows = params.receipt
    ? must(await supabase.from('payment').select(COLS).in('id', params.receipt.split(',').slice(0, 2)).is('deleted_at', null).order('shop_id')) as unknown as Row[]
    : [];
  const saved = savedRows[0] ? { ...savedRows[0], amount_paise: savedRows.reduce((acc, r) => acc + Number(r.amount_paise), 0) } : null;
  const partyIds = [...new Set([...list, ...(saved ? [saved] : [])].filter((r) => !r.transfer_id).map((r) => r.party.id))];
  const [balances, shopBalances] = await Promise.all([
    partyIds.length ? supabase.from('party_balance').select('party_id, balance_paise').in('party_id', partyIds).then((r) => must(r)) : Promise.resolve([]),
    partyIds.length ? supabase.from('party_shop_balance').select('party_id, shop_id, balance_paise').in('party_id', partyIds).then((r) => must(r)) : Promise.resolve([]),
  ]);
  const balanceOf = new Map(balances.map((b) => [b.party_id as string, Number(b.balance_paise)]));
  const shopBalanceOf = new Map(shopBalances.map((b) => [`${b.party_id}:${b.shop_id}`, Number(b.balance_paise)]));
  // One shop's payment: that shop's name and balance. A payment split over both shops: shop 1's name and the total balance.
  const waFor = (r: Row, both = false) => {
    const from = shopById.get(both ? 1 : r.shop_id);
    return waLink(r.party.phone, paymentMessage({
      party: r.party.name, direction: r.direction, amountPaise: Number(r.amount_paise), date: r.date, mode: r.mode, reference: r.reference,
      balancePaise: (both ? balanceOf.get(r.party.id) : shopBalanceOf.get(`${r.party.id}:${r.shop_id}`)) ?? 0,
      business: { name: from?.name ?? '', phone: from?.phone ?? null },
    }));
  };
  const savedWa = saved && !saved.transfer_id ? waFor(saved, savedRows.length > 1) : null;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Payments')} sub={t('Money received and paid')}>
        {!adding && <Link href="/replacements" className="btn"><RefreshCw aria-hidden />{t('Replacements')}</Link>}
        {!adding && <Link href="/payments?replace=1" className="btn"><Plus aria-hidden />{t('New replacement')}</Link>}
        {!adding && <Link href="/payments?transfer=1" className="btn"><ArrowLeftRight aria-hidden />{t('Party to party')}</Link>}
        {!adding && <Link href="/payments?new=1" className="btn btn-primary"><Plus aria-hidden />{t('New payment')}</Link>}
      </PageHeader>

      {saved && !saved.transfer_id && (
        <section className="card flex flex-wrap items-center gap-3 border-receive/40 bg-receive-soft">
          <CircleCheck className="size-6 shrink-0 text-receive" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{saved.direction === 'in'
              ? t('Payment received: {amount} from {party}', { amount: formatINR(Number(saved.amount_paise)), party: saved.party.name })
              : t('Payment made: {amount} to {party}', { amount: formatINR(Number(saved.amount_paise)), party: saved.party.name })}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">{savedRows.map((r) => <span key={r.id} className="inline-flex items-center gap-1 text-sm"><ShopTag shop={shopById.get(r.shop_id)} />{formatINR(Number(r.amount_paise))}</span>)}</div>
            <div className="text-sm text-muted-foreground">
              {savedWa ? t('Send them a WhatsApp message about it.') : <>{t('No mobile number for this party.')} <Link href={`/parties/${saved.party.id}`} className="font-medium text-foreground underline">{t('Add one')}</Link> {t('to send WhatsApp messages.')}</>}
            </div>
          </div>
          {savedWa && (
            <a href={savedWa} target="_blank" rel="noopener" className="btn border-0 bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]">
              <MessageCircle aria-hidden />Send on WhatsApp
            </a>
          )}
          <Link href="/payments" className="btn">{t('Done')}</Link>
        </section>
      )}

      {params.new && (
        <section className="space-y-3">
          <h2 className="section-title">{t('New payment')}</h2>
          <PaymentForm parties={parties} defaults={params} shops={shops} dues={dues} />
        </section>
      )}

      {params.replace && (
        <section className="space-y-3">
          <h2 className="section-title">{editing ? t('Edit replacement') : t('New replacement')}</h2>
          <p className="text-sm text-muted-foreground">{t('Customer gives back faulty items and takes good ones. Stock does not change.')} <Link href="/replacements" className="font-medium text-foreground underline">{t('See replacement analysis')}</Link></p>
          <ReplacementForm key={editing?.id ?? 'new'} parties={parties.filter((p) => p.kind !== 'supplier' || p.id === editing?.party_id)} items={products} shops={shops} lastRates={lastRates} defaultParty={params.party} edit={editing ?? undefined} />
        </section>
      )}

      {params.transfer && (
        <section className="space-y-3">
          <h2 className="section-title">{t('Party to party transfer')}</h2>
          <TransferForm parties={parties} defaults={{ from: params.from }} shops={shops} />
        </section>
      )}

      <div className="toolbar">
        <ShopFilter shops={shops} current={shop} href={(s) => `/payments?month=${month}${s ? `&shop=${s}` : ''}`} />
        <MonthNav month={month} path="/payments" keep={{ shop: shop ? String(shop) : undefined }} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">{t('Received')}</div>
          <div className="num text-lg font-semibold text-receive">{formatINR(sum('in'))}</div>
        </div>
        <div className="card py-3 sm:py-4">
          <div className="text-sm text-muted-foreground">{t('Paid')}</div>
          <div className="num text-lg font-semibold text-pay">{formatINR(sum('out'))}</div>
        </div>

        <div className="card col-span-2 py-3 sm:col-span-1 sm:py-4">
          <div className="text-sm text-muted-foreground">{t('Party to party')}</div>
          <div className="num text-lg font-semibold text-gold">{formatINR(transfers)}</div>
        </div>
      </div>

      <OutboxList kind="payment" />
      {list.length === 0 ? <Empty>{t('No payments in this month.')}</Empty> : (
        <div className="rows">
          {list.map((r) => {
            const from = r.transfer_id ? payer.get(r.transfer_id) : undefined;
            if (r.transfer_id) {
              return (
                <div key={r.id} className="row flex-wrap">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold/15 text-gold">
                    <ArrowLeftRight className="size-5" aria-label={t('Party to party')} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-semibold">
                      {from ? <Link href={`/parties/${from.id}`} className="truncate hover:underline">{from.name}</Link> : t('A party')}
                      <span className="text-gold" aria-label="paid">→</span>
                      <Link href={`/parties/${r.party.id}`} className="truncate hover:underline">{r.party.name}</Link>
                    </span>
                    <Meta><ShopTag shop={shopById.get(r.shop_id)} /><span className="whitespace-nowrap">{formatDate(r.date)}</span><span className="whitespace-nowrap">{formatTime(r.created_at)}</span><span>{t('Party transfer')}</span>{r.reference?.includes(', ') && <span>{t('Ref')} {r.reference.split(', ').slice(1).join(', ')}</span>}{r.note && <span className="text-foreground">{r.note}</span>}</Meta>
                  </span>
                  <span className="num font-semibold whitespace-nowrap text-gold">{formatINR(Number(r.amount_paise))}</span>
                  <span className="row-actions row-actions-3">
                    <ProofButton kind="payment" id={r.id} count={proofs.get(r.id) ?? 0} />
                    <ActionButton action={deletePayment} id={r.id} label={t('Delete')} danger confirm={t('Delete this transfer? Both parties\' balances go back.')} iconOnly icon={<Trash2 aria-hidden />} />
                  </span>
                </div>
              );
            }
            const inward = r.direction === 'in';
            const Icon = inward ? ArrowDownLeft : ArrowUpRight;
            return (
              <div key={r.id} className="row flex-wrap">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${inward ? 'bg-receive-soft text-receive' : 'bg-pay-soft text-pay'}`}>
                  <Icon className="size-5" aria-label={inward ? t('Received') : t('Paid')} />
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/parties/${r.party.id}`} className="block truncate font-semibold hover:underline">{r.party.name}</Link>
                  <Meta><ShopTag shop={shopById.get(r.shop_id)} /><span className="whitespace-nowrap">{formatDate(r.date)}</span><span className="whitespace-nowrap">{formatTime(r.created_at)}</span><span>{t(MODE[r.mode] ?? r.mode)}</span>{r.reference && <span>{t('Ref')} {r.reference}</span>}{r.note && <span className="text-foreground">{r.note}</span>}</Meta>
                </span>
                <span className={`num font-semibold whitespace-nowrap ${inward ? 'text-receive' : 'text-pay'}`}>
                  {inward ? '+' : '−'}{formatINR(Number(r.amount_paise))}
                </span>
                <span className="row-actions row-actions-3">
                {(() => {
                  const wa = waFor(r);
                  return wa ? (
                    <a href={wa} target="_blank" rel="noopener" title={t('Send on WhatsApp')} aria-label={`Send WhatsApp message to ${r.party.name}`}
                      className="icon-btn text-[#25D366] hover:bg-[#25D366]/15"><MessageCircle aria-hidden /></a>
                  ) : null;
                })()}
                <ProofButton kind="payment" id={r.id} count={proofs.get(r.id) ?? 0} />
                <ActionButton action={deletePayment} id={r.id} label={t('Delete')} danger confirm={t('Delete this payment?')} iconOnly icon={<Trash2 aria-hidden />} />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** What every party owes each shop, and the oldest unpaid bill there (for splitting a payment). */
async function partyDues(supabase: Awaited<ReturnType<typeof createServerSupabase>>): Promise<PartyDues> {
  const [balances, ledger] = await Promise.all([
    supabase.from('party_shop_balance').select('party_id, shop_id, balance_paise').then((r) => must(r) as { party_id: string; shop_id: number; balance_paise: number }[]),
    supabase.from('party_ledger').select('party_id, shop_id, kind, source_id, date, created_at, debit_paise, credit_paise').then((r) => must(r) as (LedgerLite & { party_id: string })[]),
  ]);
  const oldest = oldestUnpaid(ledger);
  return Object.fromEntries(balances.map((b) => {
    const k = `${b.party_id}:${b.shop_id}`;
    return [k, { balance: Number(b.balance_paise), oldest: oldest.get(k) ?? null }];
  }));
}
