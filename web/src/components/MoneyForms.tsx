'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveExpense, savePayment } from '@/app/(app)/payments/actions';
import { formObject, TextField } from '@/components/fields';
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
  return (
    <form
      className="card grid gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ ...formObject(e.currentTarget), id });
        if (r.ok) router.replace('/payments');
      }}
    >
      <label className="field">
        <span>Type</span>
        <select name="direction" defaultValue={defaults.direction === 'out' ? 'out' : 'in'}>
          <option value="in">Money received (from party)</option>
          <option value="out">Money paid (to party)</option>
        </select>
      </label>
      <label className="field sm:col-span-2">
        <span>Party</span>
        <select name="party_id" defaultValue={defaults.party ?? ''} required>
          <option value="" disabled>Choose…</option>
          {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <TextField label="Amount ₹" name="amount" inputMode="decimal" required autoFocus />
      <ModeSelect />
      <TextField label="Date" name="date" type="date" defaultValue={todayIST()} required />
      <TextField label="Reference (UTR / cheque no.)" name="reference" />
      <input type="hidden" name="invoice_id" value={defaults.invoice ?? ''} />
      <input type="hidden" name="purchase_id" value={defaults.purchase ?? ''} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>Save payment</button>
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
      <TextField label="Note" name="note" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>Save expense</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
