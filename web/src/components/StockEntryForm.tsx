'use client';

import { Factory, Package, SlidersHorizontal, Wrench } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveStockEntry } from '@/app/(app)/items/actions';
import { formObject, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import type { Item } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { useT } from '@/components/I18n';
import { k } from '@/lib/i18n';

type Kind = 'opening' | 'made' | 'used' | 'adjust';
const KIND: Record<Kind, { label: string; hint: string; icon: typeof Package }> = {
  opening: { label: k('Opening stock'), hint: k('What you have today'), icon: Package },
  made: { label: k('Made'), hint: k('Built in the workshop'), icon: Factory },
  used: { label: k('Used'), hint: k('Used in building'), icon: Wrench },
  adjust: { label: k('Adjust'), hint: k('Correct a count'), icon: SlidersHorizontal },
};

/** Quick manual stock entries. Made only for products, Used only for components. */
export function StockEntryForm({ item, showOpening }: { item: Item; showOpening: boolean }) {
  const t = useT();
  const router = useRouter();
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
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={t('Type of stock entry')}>
        {kinds.map((k) => {
          const { label, hint, icon: Icon } = KIND[k];
          const on = kind === k;
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => setKind(k)}
              className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition-colors ${on ? 'border-primary bg-primary text-white' : 'border-border bg-card hover:border-primary/40'}`}>
              <Icon className={`size-6 shrink-0 ${on ? '' : 'text-primary'}`} aria-hidden />
              <span><span className="block font-semibold">{t(label)}</span><span className={`text-sm ${on ? 'text-white/80' : 'text-muted-foreground'}`}>{t(hint)}</span></span>
            </button>
          );
        })}
      </div>
      {kind && (
        <form
          key={kind}
          className="card grid gap-4 sm:grid-cols-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const r = await save.run({ ...formObject(form), id });
            if (r.ok) { form.reset(); setId(crypto.randomUUID()); router.refresh(); }
          }}
        >
          <input type="hidden" name="item_id" value={item.id} />
          <input type="hidden" name="kind" value={kind} />
          <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
          <TextField label={`${t('Quantity')} (${item.unit})`} name="qty" inputMode="decimal" required autoFocus />
          {kind === 'adjust' && (
            <>
              <label className="field">
                <span>{t('Direction')}</span>
                <select name="direction" defaultValue="in">
                  <option value="in">{t('Add (+)')}</option>
                  <option value="out">Remove (−)</option>
                </select>
              </label>
              <TextField label={t('Reason')} name="reason" required placeholder="e.g. counted, damaged" />
            </>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
            <button className="btn btn-primary" disabled={save.state === 'saving'}>{t('Save')} {t(KIND[kind].label)}</button>
            <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
          </div>
        </form>
      )}
    </div>
  );
}
