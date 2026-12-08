import { ChevronRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { type LedgerLite, unpaidByParty } from '@/lib/allocation';
import { formatINR } from '@/lib/gst';
import { todayIST } from '@/lib/fy';
import { formatDate } from '@/lib/month';
import { getShops } from '@/lib/queries';
import { safeShop, ShopTag } from '@/components/Shop';
import { ShopFilter } from '@/components/ShopFilter';
import { reminderMessage, waLink } from '@/lib/receipt';
import { createServerSupabase } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';

const DAY = 86_400_000;

/**
 * Everyone who owes money, biggest first, with a one-tap WhatsApp reminder.
 * One row per shop: each shop's reminder is sent in that shop's name, with its own amount, bills and UPI.
 */
export default async function RemindersPage({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  const t = await getT();
  const shop = safeShop((await searchParams).shop);
  const supabase = await createServerSupabase();
  const [shops, shopBalances, parties, ledger] = await Promise.all([
    getShops(),
    // Each shop's book on its own: an advance with one shop does not hide what is owed to the other.
    supabase.from('party_shop_balance').select('party_id, shop_id, balance_paise').gt('balance_paise', 0).then((r) => must(r) as { party_id: string; shop_id: number; balance_paise: number }[]),
    supabase.from('party').select('id, name, phone').is('deleted_at', null).then((r) => must(r) as { id: string; name: string; phone: string | null }[]),
    supabase.from('party_ledger').select('party_id, shop_id, kind, source_id, date, created_at, debit_paise, credit_paise').then((r) => must(r) as (LedgerLite & { party_id: string })[]),
  ]);
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const byId = new Map(parties.map((p) => [p.id, p]));
  // Bills per party per shop: a payment to one shop never settles the other shop's bills.
  const unpaid = unpaidByParty(ledger.map((r) => ({ ...r, party_id: `${r.party_id}:${r.shop_id}` })));
  const today = Date.parse(todayIST());
  const rows = shopBalances
    .filter((b) => byId.has(b.party_id) && (!shop || b.shop_id === shop))
    .map((b) => {
      const p = byId.get(b.party_id)!;
      const from = shopById.get(b.shop_id);
      const u = unpaid.get(`${b.party_id}:${b.shop_id}`);
      const due = Number(b.balance_paise);
      const days = u ? Math.floor((today - Date.parse(u.oldest)) / DAY) : null;
      const wa = waLink(p.phone, reminderMessage({
        party: p.name, duePaise: due, bills: u?.bills ?? 0, oldest: u?.oldest ?? null, upiId: from?.upi_id,
        business: { name: from?.name ?? '', phone: from?.phone ?? null },
      }));
      return { key: `${p.id}:${b.shop_id}`, p, shopId: b.shop_id, due, u, days, wa };
    })
    .sort((a, b) => b.due - a.due);
  const total = rows.reduce((s, r) => s + r.due, 0);
  const partyCount = new Set(rows.map((r) => r.p.id)).size;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Collect money')} sub={t('Everyone who owes you, biggest first. Tap WhatsApp to send a polite reminder.')} />

      <div className="card py-3 sm:py-4">
        <div className="text-sm text-muted-foreground">{t('Total to collect from')} {partyCount} {partyCount === 1 ? 'party' : 'parties'}</div>
        <div className="num text-lg font-semibold text-receive">{formatINR(total)}</div>
      </div>

      <ShopFilter shops={shops} current={shop} href={(s) => (s ? `/reminders?shop=${s}` : '/reminders')} />

      {rows.length === 0 ? (
        <Empty>{t('Nobody owes you money right now.')}</Empty>
      ) : (
        <div className="rows">
          {rows.map(({ key, p, shopId, due, u, days, wa }) => (
            <div key={key} className="row">
              <Link href={`/parties/${p.id}?shop=${shopId}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <Meta>
                    <ShopTag shop={shopById.get(shopId)} />
                    {u ? <span>{u.bills} unpaid {u.bills === 1 ? 'bill' : 'bills'}, oldest {formatDate(u.oldest)}</span> : <span>{t('Opening balance')}</span>}
                    {days !== null && (
                      <span className={`chip ${days > 60 ? 'bg-pay-soft text-pay' : days > 30 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{days} days</span>
                    )}
                  </Meta>
                </span>
                <span className="num font-semibold whitespace-nowrap text-receive">{formatINR(due)}</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener" className="btn shrink-0 border-0 bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]" aria-label={`Send WhatsApp reminder to ${p.name} from ${shopById.get(shopId)?.name ?? ''}`}>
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
