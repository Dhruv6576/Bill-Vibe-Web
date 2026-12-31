'use client';

import { Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveReplacement, updateReplacement } from '@/app/(app)/payments/actions';
import { formObject, TextField } from '@/components/fields';
import { useT } from '@/components/I18n';
import { ShopSelect } from '@/components/MoneyForms';
import { Picker } from '@/components/Picker';
import { Balance } from '@/components/Balance';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { formatINR, groupINR, rupeesToPaise } from '@/lib/gst';
import type { LastRates } from '@/lib/queries';
import { lineTotal, netRate, type RepLine } from '@/lib/replacement';
import type { Business, Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';

type Item = { id: string; name: string; unit: string; sale_rate_paise: number };
/** rate null = not typed: follows the party's last bill rate. */
type Line = { item_id: string; name: string; unit: string; qty: string; rate: string | null };
export type ReplacementEdit = { id: string; party_id: string; shop_id: number; date: string; amount_paise: number; note: string | null; lines: RepLine[] };

const box = (paise: number) => groupINR((paise / 100).toFixed(2)).replace(/\.00$/, '');
const paise = (typed: string) => rupeesToPaise(typed || '0');

/** Customer brings back faulty items and takes good ones. Stock does not change. The amount is credit to the party. */
export function ReplacementForm({ parties, items, shops, lastRates, defaultParty, edit }: {
  parties: Party[]; items: Item[]; shops: Pick<Business, 'id' | 'name' | 'short_name'>[]; lastRates: LastRates; defaultParty?: string; edit?: ReplacementEdit;
}) {
  const t = useT();
  const router = useRouter();
  const save = useSave(edit ? updateReplacement : saveReplacement);
  const [id] = useState(() => edit?.id ?? crypto.randomUUID());
  const [partyId, setPartyId] = useState(parties.find((p) => p.id === (edit?.party_id ?? defaultParty))?.id ?? '');
  const [lines, setLines] = useState<Line[]>(() => (edit?.lines ?? []).map((l) => ({ item_id: l.item_id, name: l.name, unit: l.unit, qty: String(l.qty), rate: l.rate_paise === undefined ? null : box(l.rate_paise) })));
  // null = follow the items total. A typed amount stays as typed.
  const [typed, setTyped] = useState<string | null>(() =>
    edit && (edit.lines.some((l) => l.rate_paise === undefined) || edit.lines.reduce((s, l) => s + lineTotal(l), 0) !== Number(edit.amount_paise)) ? box(Number(edit.amount_paise)) : null);
  const party = parties.find((p) => p.id === partyId);
  const ok = !!partyId && lines.length > 0 && lines.every((l) => Number(l.qty) > 0);

  const billRate = (iid: string) => { const last = lastRates[`${partyId}:${iid}`]; return last && netRate(last); };
  const priced = lines.map((l) => {
    const bill = billRate(l.item_id);
    const rate = l.rate ?? box(bill ?? Number(items.find((i) => i.id === l.item_id)?.sale_rate_paise ?? 0));
    const rate_paise = paise(rate) || 0;
    return { ...l, bill, rate, rate_paise, total: lineTotal({ qty: Number(l.qty) || 0, rate_paise }) };
  });
  const total = priced.reduce((s, l) => s + l.total, 0);
  const amount = typed ?? (total ? box(total) : '');
  const change = (iid: string, v: Partial<Line>) => setLines(lines.map((x) => (x.item_id === iid ? { ...x, ...v } : x)));

  const addItem = (iid: string) => {
    const it = items.find((i) => i.id === iid);
    if (!it) return;
    if (lines.some((l) => l.item_id === iid)) return setLines(lines.map((l) => (l.item_id === iid ? { ...l, qty: String(Number(l.qty || 0) + 1) } : l)));
    setLines([...lines, { item_id: it.id, name: it.name, unit: it.unit, qty: '1', rate: null }]);
  };

  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); }}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({
          ...formObject(e.currentTarget), id, party_id: partyId, amount: amount || '0',
          lines: JSON.stringify(priced.map((l) => ({ item_id: l.item_id, name: l.name, unit: l.unit, qty: Number(l.qty), rate_paise: l.rate_paise }))),
        });
        if (r.ok) router.push('/replacements');
      }}
    >
      <div className="sm:col-span-3">
        {party ? (
          <div className="field">
            <span>{t('Party')}</span>
            <div className="flex items-center gap-2">
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                <strong className="min-w-0 truncate">{party.name}</strong>
                {party.balance_paise !== undefined && <span className="num text-sm whitespace-nowrap"><Balance paise={party.balance_paise} /></span>}
              </span>
              <button type="button" className="btn btn-quiet" onClick={() => setPartyId('')}><X aria-hidden />{t('Change')}</button>
            </div>
          </div>
        ) : (
          <Picker label={t('Party')} placeholder={t('Search party name')} autoFocus
            options={parties.map((p) => ({ id: p.id, label: p.name, sub: p.phone ?? undefined, amount: p.balance_paise }))} onPick={setPartyId} />
        )}
      </div>

      <div className="space-y-2 sm:col-span-3">
        <Picker label={t('Items replaced')} placeholder={t('Search item name')} options={items.map((i) => ({ id: i.id, label: i.name, sub: i.unit }))} onPick={addItem} />
        {lines.length > 0 && (
          <div className="rows">
            {priced.map((l) => (
              <div key={l.item_id} className="row flex-wrap">
                <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <span className="block truncate font-semibold">{l.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {l.bill === undefined ? (partyId ? t('Not billed to this party yet: item price') : t('Item price')) : t('Last bill price {amount}', { amount: formatINR(l.bill) })}
                  </span>
                </span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input aria-label={`${t('Quantity')}: ${l.name}`} inputMode="decimal" className="num w-16 rounded-lg border bg-background px-2 py-1.5 text-right" value={l.qty}
                    onChange={(e) => change(l.item_id, { qty: e.target.value })} />
                  <span className="text-muted-foreground">{l.unit}</span>
                </label>
                <label className="flex items-center gap-1.5 text-sm">
                  <span className="text-muted-foreground">× ₹</span>
                  <input aria-label={`${t('Price ₹')}: ${l.name}`} inputMode="decimal" className="num w-24 rounded-lg border bg-background px-2 py-1.5 text-right" value={l.rate} placeholder="0"
                    onChange={(e) => change(l.item_id, { rate: groupINR(e.target.value) })} />
                </label>
                <span className="num ml-auto min-w-24 text-right font-semibold whitespace-nowrap">{formatINR(l.total)}</span>
                <button type="button" className="icon-btn text-pay hover:bg-pay-soft" title={t('Remove')} aria-label={`${t('Remove')}: ${l.name}`}
                  onClick={() => setLines(lines.filter((x) => x.item_id !== l.item_id))}><Trash2 aria-hidden /></button>
              </div>
            ))}
            <div className="row bg-muted/40">
              <span className="flex-1 font-semibold">{t('Items total')}</span>
              <span className="num text-lg font-bold whitespace-nowrap">{formatINR(total)}</span>
              <span className="size-9 shrink-0" aria-hidden />
            </div>
          </div>
        )}
      </div>

      <label className="field">
        <span>{t('Amount given to party ₹')}</span>
        <input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => setTyped(groupINR(e.target.value))} />
        {typed !== null && total > 0 && paise(typed) !== total && (
          <button type="button" className="mt-1 text-left text-sm font-semibold text-foreground underline" onClick={() => setTyped(null)}>{t('Use items total {amount}', { amount: formatINR(total) })}</button>
        )}
        <span className="mt-1 text-xs text-muted-foreground">{t('Goes to the party as credit (they owe you less). Leave 0 if no money.')}</span>
      </label>
      <TextField label={t('Date')} name="date" type="date" defaultValue={edit?.date ?? todayIST()} required />
      <ShopSelect shops={shops} defaultShop={edit?.shop_id} />
      <div className="sm:col-span-3"><TextField label={t('Note')} name="note" defaultValue={edit?.note ?? ''} placeholder={t('Optional, e.g. burnt transformer')} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving' || !ok}>
          {edit ? t('Save changes') : t('Save replacement')}{rupeesToPaise(amount || '0') > 0 ? ` ${formatINR(rupeesToPaise(amount))}` : ''}
        </button>
        {edit && <Link href="/replacements" className="btn">{t('Cancel')}</Link>}
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
