'use client';

import { useState } from 'react';
import { saveItem } from '@/app/(app)/items/actions';
import { useT } from '@/components/I18n';
import { SaveStatus } from '@/components/SaveStatus';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { groupINR, GST_RATES, type GstRate, moneyTyping, rupeesToPaise } from '@/lib/gst';
import type { ItemWithStock } from '@/lib/queries';
import { useSave } from '@/lib/useSave';

/** "Add <typed name> as a new item" from the bill's item search: saves the item, then the bill adds it as a line. */
export function QuickItem({ name, mode, noGst, onSaved, onClose }: {
  name: string; mode: 'invoice' | 'purchase'; noGst: boolean; onSaved: (item: ItemWithStock) => void; onClose: () => void;
}) {
  const t = useT();
  const save = useSave(saveItem);
  const [id] = useState(() => crypto.randomUUID());
  const rateName = mode === 'invoice' ? 'sale_rate' : 'purchase_rate';

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('New item')}</DialogTitle>
          <DialogDescription>{t('It is saved in Items & Stock and added to this bill.')}</DialogDescription>
        </DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={async (e) => {
          e.preventDefault();
          e.stopPropagation(); // the bill form around this dialog must not submit
          const input = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          input.kind = mode === 'invoice' ? 'product' : 'component';
          const r = await save.run({ id, input });
          if (!r.ok) return;
          const rate = rupeesToPaise(input[rateName] || '0');
          onSaved({
            id, name: input.name.trim(), kind: input.kind as ItemWithStock['kind'], unit: input.unit.trim(), hsn: input.hsn?.trim() || null,
            gst_rate: Number(input.gst_rate) as GstRate, sale_rate_paise: mode === 'invoice' ? rate : 0, purchase_rate_paise: mode === 'purchase' ? rate : 0,
            low_stock_qty: 0, deleted_at: null, stock: 0,
          });
        }}>
          <label className="field col-span-2"><span>{t('Item name')}</span><input name="name" defaultValue={name} required autoFocus /></label>
          <label className="field"><span>{t('Unit')}</span><input name="unit" defaultValue="pcs" required /></label>
          <label className="field"><span>{mode === 'invoice' ? t('Sale rate') : t('Purchase rate')} ₹</span>
            <input name={rateName} inputMode="decimal" onChange={moneyTyping} defaultValue={groupINR('')} placeholder="0" /></label>
          {noGst ? <input type="hidden" name="gst_rate" value="18" /> : <>
            <label className="field"><span>{t('GST %')}</span>
              <select name="gst_rate" defaultValue="18">{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</select></label>
            <label className="field"><span>{t('HSN code')}</span><input name="hsn" inputMode="numeric" /></label>
          </>}
          <div className="col-span-2 flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" disabled={save.state === 'saving'}>{t('Save and add')}</button>
            <button type="button" className="btn btn-quiet" onClick={onClose}>{t('Cancel')}</button>
            <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
