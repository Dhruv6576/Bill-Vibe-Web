import { ChevronRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { Empty, Meta, PageHeader } from '@/components/kit';
import { must } from '@/lib/action';
import { type LedgerLite, unpaidByParty } from '@/lib/allocation';
import { formatINR } from '@/lib/gst';
import { todayIST } from '@/lib/fy';
import { formatDate } from '@/lib/month';
import { getBusiness } from '@/lib/queries';
import { reminderMessage, waLink } from '@/lib/receipt';
import { createServerSupabase } from '@/lib/supabase/server';

const DAY = 86_400_000;

/** Everyone who owes money, biggest first, with a one-tap WhatsApp reminder. */
export default async function RemindersPage() {
  const supabase = await createServerSupabase();
  const [business, balances, parties, ledger] = await Promise.all([
    getBusiness(),
    supabase.from('party_balance').select('party_id, balance_paise').gt('balance_paise', 0).then((r) => must(r) as { party_id: string; balance_paise: number }[]),
    supabase.from('party').select('id, name, phone').is('deleted_at', null).then((r) => must(r) as { id: string; name: string; phone: string | null }[]),
    supabase.from('party_ledger').select('party_id, kind, source_id, date, created_at, debit_paise, credit_paise').then((r) => must(r) as (LedgerLite & { party_id: string })[]),
  ]);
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
      }));
      return { p, due, u, days, wa };
    })
    .sort((a, b) => b.due - a.due);
  const total = rows.reduce((s, r) => s + r.due, 0);

  return (
    <div className="space-y-4">
      <PageHeader title="Collect money" sub="Everyone who owes you, biggest first. Tap WhatsApp to send a polite reminder." />

      <div className="card py-3 sm:py-4">
        <div className="text-sm text-muted-foreground">Total to collect from {rows.length} {rows.length === 1 ? 'party' : 'parties'}</div>
        <div className="num text-lg font-semibold text-receive">{formatINR(total)}</div>
      </div>

      {rows.length === 0 ? (
        <Empty>Nobody owes you money right now.</Empty>
      ) : (
        <div className="rows">
          {rows.map(({ p, due, u, days, wa }) => (
            <div key={p.id} className="row">
              <Link href={`/parties/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <Meta>
                    {u ? <span>{u.bills} unpaid {u.bills === 1 ? 'bill' : 'bills'}, oldest {formatDate(u.oldest)}</span> : <span>Opening balance</span>}
                    {days !== null && (
                      <span className={`chip ${days > 60 ? 'bg-pay-soft text-pay' : days > 30 ? 'bg-warn-soft text-warn' : 'bg-hover-2 text-muted-foreground'}`}>{days} days</span>
                    )}
                  </Meta>
                </span>
                <span className="num font-semibold whitespace-nowrap text-receive">{formatINR(due)}</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener" className="btn shrink-0 border-0 bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]" aria-label={`Send WhatsApp reminder to ${p.name}`}>
                  <MessageCircle aria-hidden /><span className="hidden sm:inline">Remind</span>
                </a>
              ) : (
                <Link href={`/parties/${p.id}`} className="shrink-0 text-xs text-muted-foreground underline">Add mobile</Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
