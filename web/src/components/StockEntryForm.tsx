'use client';

import { useState } from 'react';
import { saveStockEntry } from '@/app/(app)/items/actions';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import type { Item } from '@/lib/types';
import { useSave } from '@/lib/useSave';

type Kind = 'opening' | 'made' | 'used' | 'adjust';
const LABEL: Record<Kind, string> = { opening: 'Opening stock', made: 'Made', used: 'Used', adjust: 'Adjust' };

/** Quick manual stock entries. Made only for products, Used only for components. */
export function StockEntryForm({ item, showOpening }: { item: Item; showOpening: boolean }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const save = useSave(saveStockEntry);
  const [id, setId] = useState(() => crypto.randomUUID()); // same id on retry = no double entry
  const kinds: Kind[] = [
    ...(showOpening ? (['opening'] as const) : []),
    item.kind === 'product' ? 'made' : 'used',
    'adjust',
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <button key={k} type="button" className={`btn ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>
            {LABEL[k]}
          </button>
        ))}
      </div>
      {kind && (
        <form
          key={kind}
          className="card grid gap-3 sm:grid-cols-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const r = await save.run({ ...formObject(form), id });
            if (r.ok) { form.reset(); setId(crypto.randomUUID()); }
          }}
        >
          <input type="hidden" name="item_id" value={item.id} />
          <input type="hidden" name="kind" value={kind} />
          <TextField label="Date" name="date" type="date" defaultValue={todayIST()} required />
          <TextField label={`Quantity (${item.unit})`} name="qty" inputMode="decimal" required autoFocus />
          {kind === 'adjust' && (
            <>
              <label className="field">
                <span>Direction</span>
                <select name="direction" defaultValue="in">
                  <option value="in">Add (+)</option>
                  <option value="out">Remove (−)</option>
                </select>
              </label>
              <TextField label="Reason" name="reason" required />
            </>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
            <button className="btn btn-primary" disabled={save.state === 'saving'}>Save {LABEL[kind]}</button>
            <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
          </div>
        </form>
      )}
    </div>
  );
}
