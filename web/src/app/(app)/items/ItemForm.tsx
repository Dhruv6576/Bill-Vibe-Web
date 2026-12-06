'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { groupINR, GST_RATES, moneyTyping } from '@/lib/gst';
import type { Item } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { saveItem } from './actions';
import { useT } from '@/components/I18n';

const rupeeText = (p?: number) => (p ? groupINR(String(p / 100)) : '');

export function ItemForm({ item }: { item?: Item }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveItem);
  const [id] = useState(() => item?.id ?? crypto.randomUUID());
  // A product is mainly sold, a component mainly bought: that rate comes first and stands out.
  const [kind, setKind] = useState<Item['kind']>(item?.kind ?? 'product');
  const rate = (name: 'sale_rate' | 'purchase_rate', main: boolean) => {
    const label = name === 'sale_rate' ? t('Sale rate') : t('Purchase rate');
    const value = rupeeText(name === 'sale_rate' ? item?.sale_rate_paise : item?.purchase_rate_paise);
    return (
      <label key={name} className={`field ${main ? 'rounded-xl border-2 border-gold/60 bg-gold/10 p-3' : 'p-3 opacity-80'}`}>
        <span className={main ? 'font-semibold text-gold' : ''}>{label} ₹ (before GST){main ? '' : ', optional'}</span>
        <input name={name} defaultValue={value} inputMode="decimal" onChange={moneyTyping} />
        <span className="mt-1 text-xs text-muted-foreground">
          {name === 'sale_rate' ? t('Filled in when you make an invoice.') : t('Filled in when you enter a purchase.')}
        </span>
      </label>
    );
  };

  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ id, input: formObject(e.currentTarget) });
        if (r.ok && !item) router.push(`/items/${r.data.id}`);
      }}
    >
      <TextField label={t('Item name')} name="name" defaultValue={item?.name} required autoFocus={!item} />
      <label className="field">
        <span>{t('Type')}</span>
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as Item['kind'])}>
          <option value="product">{t('Finished product (we sell)')}</option>
          <option value="component">{t('Component (we buy and use)')}</option>
        </select>
      </label>
      <TextField label={t('Unit')} name="unit" defaultValue={item?.unit ?? 'pcs'} required />
      <TextField label={t('HSN code')} name="hsn" defaultValue={item?.hsn ?? ''} inputMode="numeric" />
      <label className="field">
        <span>{t('GST %')}</span>
        <select name="gst_rate" defaultValue={String(item?.gst_rate ?? 18)}>
          {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
        </select>
      </label>
      {kind === 'product' ? [rate('sale_rate', true), rate('purchase_rate', false)] : [rate('purchase_rate', true), rate('sale_rate', false)]}
      <TextField label={t('Warn when stock is at or below')} name="low_stock_qty" defaultValue={item?.low_stock_qty ? String(item.low_stock_qty) : ''} inputMode="decimal" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{item ? t('Save changes') : t('Add item')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
