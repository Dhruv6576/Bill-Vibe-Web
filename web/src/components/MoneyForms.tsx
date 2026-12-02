'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveExpense, savePayment } from '@/app/(app)/payments/actions';
import { formObject, TextField } from '@/components/fields';
import { Picker } from '@/components/Picker';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import type { Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';

const MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank transfer'], ['cheque', 'Cheque']] as const;

function ModeSelect() {
  return (
    <label className="field">
      <span>Paid by</span>
      <select name="mode" defaultValue="cash">{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
}

export function PaymentForm({ parties, defaults }: {
  parties: Party[]; defaults: { party?: string; direction?: string; invoice?: string; purchase?: string };
}) {
  const router = useRouter();
  const save = useSave(savePayment);
  const [id] = useState(() => crypto.randomUUID()); // same id on retry = no duplicate payment
  const [partyId, setPartyId] = useState(defaults.party ?? '');
  const party = parties.find((p) => p.id === partyId);
  return (
    <form
      className="card grid gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ ...formObject(e.currentTarget), id });
        if (r.ok) router.replace('/payments');
      }}
    >
      <fieldset className="sm:col-span-3">
        <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['in', 'Money received', 'from party', 'has-checked:border-receive has-checked:bg-receive-soft has-checked:text-receive'],
            ['out', 'Money paid', 'to party', 'has-checked:border-pay has-checked:bg-pay-soft has-checked:text-pay']] as const).map(([v, label, hint, on]) => (
            <label key={v} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border bg-white px-3 ${on}`}>
              <input type="radio" name="direction" value={v} defaultChecked={(defaults.direction === 'out' ? 'out' : 'in') === v} className="size-5 accent-primary" />
              <span><span className="block font-semibold">{label}</span><span className="text-sm opacity-80">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-3">
        <input type="hidden" name="party_id" value={partyId} />
        {party ? (
          <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
            <div className="min-w-0 flex-1"><div className="text-sm text-muted-foreground">Party</div><div className="font-semibold">{party.name}</div></div>
            <button type="button" className="btn" onClick={() => setPartyId('')}>Change</button>
          </div>
        ) : (
          <Picker label="Party" placeholder="Search party name" options={parties.map((p) => ({ id: p.id, label: p.name, sub: p.phone ?? undefined }))} onPick={setPartyId} />
        )}
      </div>
      <TextField label="Amount ₹" name="amount" inputMode="decimal" required autoFocus={!!party} />
      <ModeSelect />
      <TextField label="Date" name="date" type="date" defaultValue={todayIST()} required />
      <TextField label="Reference (UTR / cheque no.)" name="reference" placeholder="Optional" />
      <input type="hidden" name="invoice_id" value={defaults.invoice ?? ''} />
      <input type="hidden" name="purchase_id" value={defaults.purchase ?? ''} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving' || !partyId}>Save payment</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

export function ExpenseForm({ categories }: { categories: string[] }) {
  const router = useRouter();
  const save = useSave(saveExpense);
  const [id, setId] = useState(() => crypto.randomUUID()); // new id only after a successful save
  return (
    <form
      className="card grid gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id });
        if (r.ok) { form.reset(); setId(crypto.randomUUID()); router.refresh(); }
      }}
    >
      <label className="field">
        <span>Category</span>
        <input name="category" list="expense-categories" required placeholder="e.g. Electricity" />
        <datalist id="expense-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <TextField label="Amount ₹" name="amount" inputMode="decimal" required />
      <TextField label="Date" name="date" type="date" defaultValue={todayIST()} required />
      <ModeSelect />
      <TextField label="Note" name="note" placeholder="Optional" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>Save expense</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
