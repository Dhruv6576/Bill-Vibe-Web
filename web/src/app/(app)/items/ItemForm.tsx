'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { GST_RATES } from '@/lib/gst';
import type { Item } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { saveItem } from './actions';

const rupeeText = (p?: number) => (p ? (p / 100).toFixed(2) : '');

export function ItemForm({ item }: { item?: Item }) {
  const router = useRouter();
  const save = useSave(saveItem);
  const [id] = useState(() => item?.id ?? crypto.randomUUID());

  return (
    <form
      className="card grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ id, input: formObject(e.currentTarget) });
        if (r.ok && !item) router.push(`/items/${r.data.id}`);
      }}
    >
      <TextField label="Item name" name="name" defaultValue={item?.name} required autoFocus={!item} />
      <label className="field">
        <span>Type</span>
        <select name="kind" defaultValue={item?.kind ?? 'product'}>
          <option value="product">Finished product (we sell)</option>
          <option value="component">Component (we buy and use)</option>
        </select>
      </label>
      <TextField label="Unit" name="unit" defaultValue={item?.unit ?? 'pcs'} required />
      <TextField label="HSN code" name="hsn" defaultValue={item?.hsn ?? ''} inputMode="numeric" />
      <label className="field">
        <span>GST %</span>
        <select name="gst_rate" defaultValue={String(item?.gst_rate ?? 18)}>
          {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
        </select>
      </label>
      <TextField label="Sale rate ₹ (before GST)" name="sale_rate" defaultValue={rupeeText(item?.sale_rate_paise)} inputMode="decimal" />
      <TextField label="Purchase rate ₹ (before GST)" name="purchase_rate" defaultValue={rupeeText(item?.purchase_rate_paise)} inputMode="decimal" />
      <TextField label="Warn when stock is at or below" name="low_stock_qty" defaultValue={item?.low_stock_qty ? String(item.low_stock_qty) : ''} inputMode="decimal" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{item ? 'Save changes' : 'Add item'}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
