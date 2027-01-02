import { renderToBuffer } from '@react-pdf/renderer';
import { openingDateFor, openingFor } from '@/lib/register';
import { createElement } from 'react';
import { maybe, must } from '@/lib/action';
import { fyLabel, todayIST } from '@/lib/fy';
import { shopMode } from '@/lib/appKey';
import { getShop, getShops } from '@/lib/queries';
import { statementFor } from '@/lib/statement';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { assetDataUri, pdfResponse } from '@/pdf/assets';
import { StatementPdf } from '@/pdf/StatementPdf';

const LABEL: Record<string, string> = { invoice: 'Invoice', purchase: 'Purchase', payment_in: 'Payment received', payment_out: 'Payment made', replacement: '' };
const isDate = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function GET(req: Request, { params }: { params: Promise<{ partyId: string }> }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response('Please log in', { status: 401 });

  const { partyId } = await params;
  const url = new URL(req.url);
  const today = todayIST();
  const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : `${fyLabel(today).slice(0, 4)}-04-01`;
  const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today;

  // ?shop=1|2: one shop's book on that shop's letterhead. Without it: both shops, each line tagged.
  // Only shop 1 open (app key): always shop 1's statement.
  const shop = (await shopMode()) === 'one' ? 1 : ['1', '2'].includes(url.searchParams.get('shop') ?? '') ? Number(url.searchParams.get('shop')) : null;
  let ledgerQuery = supabase.from('party_ledger').select('*').eq('party_id', partyId).neq('kind', 'opening');
  if (shop) ledgerQuery = ledgerQuery.eq('shop_id', shop);
  const [business, shops, party, ledger] = await Promise.all([
    getShop(shop ?? 1),
    getShops(),
    supabase.from('party').select('*').eq('id', partyId).maybeSingle().then((r) => maybe(r) as Party | null),
    ledgerQuery.then((r) => must(r)),
  ]);
  if (!business || !party) return new Response('Not found', { status: 404 });
  const tag = new Map(shops.map((s) => [s.id, s.short_name || s.name]));

  const st = statementFor(ledger as { date: string; created_at: string; debit_paise: number; credit_paise: number; kind: string; ref_shared: string; shop_id: number; items: string | null }[],
    openingFor(party, shop), from, to);
  // ref_shared: another party's nickname in place of its real name (party transfers). This PDF goes out.
  const rows = st.rows.map((r) => ({
    date: r.date, particulars: `${shop ? '' : `[${tag.get(r.shop_id)}] `}${[LABEL[r.kind] ?? r.kind, r.ref_shared].filter(Boolean).join(' ')}`, items: r.items, debit: Number(r.debit_paise), credit: Number(r.credit_paise), balance: r.balance,
  }));
  // Opening row date: the party's opening date, or the start of the period when that is later.
  const od = openingDateFor(party, shop);
  const openingDate = od && od > from ? od : from;
  const logo = await assetDataUri(business.logo_path);
  const buf = await renderToBuffer(createElement(StatementPdf, { business, party, from, to, opening: st.opening, openingDate, rows, closing: st.closing, logo }) as Parameters<typeof renderToBuffer>[0]);
  return pdfResponse(buf, `Statement-${party.name.replace(/[^\w-]+/g, '_')}${shop ? `-${tag.get(shop)?.replace(/[^\w-]+/g, '')}` : ''}-${to}.pdf`);
}
