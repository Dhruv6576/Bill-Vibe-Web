import { ChevronRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { type LedgerLite, unpaidByParty } from '@/lib/allocation';
import { formatINR } from '@/lib/gst';
import { todayIST } from '@/lib/fy';
import { formatDate } from '@/lib/month';
import { getBusiness, getShops } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { reminderMessage, waLink } from '@/lib/receipt';
import { createServerSupabase } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';

const DAY = 86_400_000;

/** Everyone who owes money, biggest first, with a one-tap WhatsApp reminder. */
export default async function RemindersPage() {
  const t = await getT();
  const supabase = await createServerSupabase();
  const [business, shops, shopBalances, parties, ledger] = await Promise.all([
    getBusiness(),
    getShops(),
    // Each shop's book on its own: an advance with one shop does not hide what is owed to the other.
    supabase.from('party_shop_balance').select('party_id, shop_id, balance_paise').gt('balance_paise', 0).then((r) => must(r) as { party_id: string; shop_id: number; balance_paise: number }[]),
    supabase.from('party').select('id, name, phone').is('deleted_at', null).then((r) => must(r) as { id: string; name: string; phone: string | null }[]),
    supabase.from('party_ledger').select('party_id, shop_id, kind, source_id, date, created_at, debit_paise, credit_paise').then((r) => must(r) as (LedgerLite & { party_id: string })[]),
  ]);
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const perParty = new Map<string, { shop_id: number; due: number }[]>();
  for (const b of shopBalances) perParty.set(b.party_id, [...(perParty.get(b.party_id) ?? []), { shop_id: b.shop_id, due: Number(b.balance_paise) }].sort((x, y) => x.shop_id - y.shop_id));
  const balances = [...perParty].map(([party_id, list]) => ({ party_id, balance_paise: list.reduce((t, x) => t + x.due, 0), list }));
  const byId = new Map(parties.map((p) => [p.id, p]));
  const unpaid = unpaidByParty(ledger);
  const today = Date.parse(todayIST());
  const rows = balances
    .filter((b) => byId.has(b.party_id))
    .map((b) => {
      const p = byId.get(b.party_id)!;
      const u = unpaid.get(p.id);
      const due = Number(b.balance_paise);
      const days = u ? Math.floor((today - Date.parse(u.oldest)) / DAY) : null;
      const wa = waLink(p.phone, reminderMessage({
        party: p.name, duePaise: due, bills: u?.bills ?? 0, oldest: u?.oldest ?? null, upiId: business?.upi_id,
        business: { name: business?.name ?? '', phone: business?.phone ?? null },
        byShop: b.list.map((x) => ({ name: shopById.get(x.shop_id)?.name ?? '', duePaise: x.due })),
      }));
      return { p, due, u, days, wa, list: b.list };
    })
    .sort((a, b) => b.due - a.due);
  const total = rows.reduce((s, r) => s + r.due, 0);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Collect money')} sub={t('Everyone who owes you, biggest first. Tap WhatsApp to send a polite reminder.')} />

      <div className="card py-3 sm:py-4">
        <div className="text-sm text-muted-foreground">{t('Total to collect from')} {rows.length} {rows.length === 1 ? 'party' : 'parties'}</div>
        <div className="num text-lg font-semibold text-receive">{formatINR(total)}</div>
      </div>

      {rows.length === 0 ? (
        <Empty>{t('Nobody owes you money right now.')}</Empty>
      ) : (
        <div className="rows">
          {rows.map(({ p, due, u, days, wa, list }) => (
            <div key={p.id} className="row">
              <Link href={`/parties/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <Meta>
                    {u ? <span>{u.bills} unpaid {u.bills === 1 ? 'bill' : 'bills'}, oldest {formatDate(u.oldest)}</span> : <span>{t('Opening balance')}</span>}
                    {days !== null && (
                      <span className={`chip ${days > 60 ? 'bg-pay-soft text-pay' : days > 30 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{days} days</span>
                    )}
                  </Meta>
                </span>
                <span className="text-right">
                  <span className="num block font-semibold whitespace-nowrap text-receive">{formatINR(due)}</span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {list.map((x) => <span key={x.shop_id} className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ShopTag shop={shopById.get(x.shop_id)} className="!px-1.5 !py-0 text-[0.68rem]" /><span className="num">{formatINR(x.due)}</span></span>)}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener" className="btn shrink-0 border-0 bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]" aria-label={`Send WhatsApp reminder to ${p.name}`}>
                  <MessageCircle aria-hidden /><span className="hidden sm:inline">{t('Remind')}</span>
                </a>
              ) : (
                <Link href={`/parties/${p.id}`} className="shrink-0 text-xs text-muted-foreground underline">{t('Add mobile')}</Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
