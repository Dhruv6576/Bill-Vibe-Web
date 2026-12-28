'use client';

import { Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveReplacement } from '@/app/(app)/payments/actions';
import { formObject, TextField } from '@/components/fields';
import { useT } from '@/components/I18n';
import { ShopSelect } from '@/components/MoneyForms';
import { Picker } from '@/components/Picker';
import { Balance } from '@/components/Balance';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { formatINR, groupINR, rupeesToPaise } from '@/lib/gst';
import type { Business, Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';

type Item = { id: string; name: string; unit: string };
type Line = { item_id: string; name: string; unit: string; qty: string };

/** Customer brings back faulty items and takes good ones. Stock does not change. The amount is credit to the party. */
export function ReplacementForm({ parties, items, shops, defaultParty }: {
  parties: Party[]; items: Item[]; shops: Pick<Business, 'id' | 'name' | 'short_name'>[]; defaultParty?: string;
}) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveReplacement);
  const [id] = useState(() => crypto.randomUUID());
  const [partyId, setPartyId] = useState(parties.some((p) => p.id === defaultParty) ? defaultParty! : '');
  const [lines, setLines] = useState<Line[]>([]);
  const [amount, setAmount] = useState('');
  const party = parties.find((p) => p.id === partyId);
  const ok = !!partyId && lines.length > 0 && lines.every((l) => Number(l.qty) > 0);

  const addItem = (iid: string) => {
    const it = items.find((i) => i.id === iid);
    if (!it) return;
    if (lines.some((l) => l.item_id === iid)) return setLines(lines.map((l) => (l.item_id === iid ? { ...l, qty: String(Number(l.qty || 0) + 1) } : l)));
    setLines([...lines, { item_id: it.id, name: it.name, unit: it.unit, qty: '1' }]);
  };

  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); }}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({
          ...formObject(e.currentTarget), id, party_id: partyId, amount: amount || '0',
          lines: JSON.stringify(lines.map((l) => ({ ...l, qty: Number(l.qty) }))),
        });
        if (r.ok) router.push('/replacements');
      }}
    >
      <div className="sm:col-span-3">
        {party ? (
          <div className="field">
            <span>{t('Party')}</span>
            <div className="flex items-center gap-2">
              <strong className="min-w-0 flex-1 truncate">{party.name}</strong>
              {party.balance_paise !== undefined && <span className="text-sm"><Balance paise={party.balance_paise} /></span>}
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
          <ul className="rows">
            {lines.map((l) => (
              <li key={l.item_id} className="row">
                <span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input aria-label={t('Quantity')} inputMode="decimal" className="w-20 rounded-lg border bg-background px-2 py-1.5 text-right" value={l.qty}
                    onChange={(e) => setLines(lines.map((x) => (x.item_id === l.item_id ? { ...x, qty: e.target.value } : x)))} />
                  <span className="text-muted-foreground">{l.unit}</span>
                </label>
                <button type="button" className="grid size-9 place-items-center rounded-full text-pay hover:bg-pay-soft" aria-label={t('Remove')}
                  onClick={() => setLines(lines.filter((x) => x.item_id !== l.item_id))}><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="field">
        <span>{t('Amount given to party ₹')}</span>
        <input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => setAmount(groupINR(e.target.value))} />
        <span className="mt-1 text-xs text-muted-foreground">{t('Goes to the party as credit (they owe you less). Leave 0 if no money.')}</span>
      </label>
      <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
      <ShopSelect shops={shops} />
      <div className="sm:col-span-3"><TextField label={t('Note')} name="note" placeholder={t('Optional, e.g. burnt transformer')} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving' || !ok}>
          {t('Save replacement')}{rupeesToPaise(amount || '0') > 0 ? ` ${formatINR(rupeesToPaise(amount))}` : ''}
        </button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
