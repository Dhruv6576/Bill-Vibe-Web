import { renderToBuffer } from '@react-pdf/renderer';
import { createElement } from 'react';
import { maybe, must } from '@/lib/action';
import { fyLabel, todayIST } from '@/lib/fy';
import { getBusiness } from '@/lib/queries';
import { statementFor } from '@/lib/statement';
import { createServerSupabase } from '@/lib/supabase/server';
import type { Party } from '@/lib/types';
import { assetDataUri, pdfResponse } from '@/pdf/assets';
import { StatementPdf } from '@/pdf/StatementPdf';

const LABEL: Record<string, string> = { invoice: 'Invoice', purchase: 'Purchase', payment_in: 'Payment received', payment_out: 'Payment made' };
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

  const [business, party, ledger] = await Promise.all([
    getBusiness(),
    supabase.from('party').select('*').eq('id', partyId).maybeSingle().then((r) => maybe(r) as Party | null),
    supabase.from('party_ledger').select('*').eq('party_id', partyId).neq('kind', 'opening').then((r) => must(r)),
  ]);
  if (!business || !party) return new Response('Not found', { status: 404 });

  const st = statementFor(ledger as { date: string; created_at: string; debit_paise: number; credit_paise: number; kind: string; ref: string }[],
    Number(party.opening_balance_paise), from, to);
  const rows = st.rows.map((r) => ({
    date: r.date, particulars: `${LABEL[r.kind] ?? r.kind} ${r.ref}`, debit: Number(r.debit_paise), credit: Number(r.credit_paise), balance: r.balance,
  }));
  const logo = await assetDataUri(business.logo_path);
  const buf = await renderToBuffer(createElement(StatementPdf, { business, party, from, to, opening: st.opening, rows, closing: st.closing, logo }) as Parameters<typeof renderToBuffer>[0]);
  return pdfResponse(buf, `Statement-${party.name.replace(/[^\w-]+/g, '_')}-${to}.pdf`);
}
