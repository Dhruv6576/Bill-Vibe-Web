'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { saveExpense, savePayment, saveTransfer } from '@/app/(app)/payments/actions';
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
        if (r.ok) router.replace(`/payments?receipt=${id}`);
      }}
    >
      <fieldset className="sm:col-span-3">
        <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['in', 'Money received', 'from party', 'has-checked:border-receive has-checked:bg-receive-soft has-checked:text-receive'],
            ['out', 'Money paid', 'to party', 'has-checked:border-pay has-checked:bg-pay-soft has-checked:text-pay']] as const).map(([v, label, hint, on]) => (
            <label key={v} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 ${on}`}>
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

/** Party 1 pays Party 2 directly. Both balances go down; our cash and bank are not touched. */
export function TransferForm({ parties, defaults }: { parties: Party[]; defaults: { from?: string } }) {
  const router = useRouter();
  const save = useSave(saveTransfer);
  const [id] = useState(() => crypto.randomUUID());
  const [from, setFrom] = useState(defaults.from ?? '');
  const [to, setTo] = useState('');
  const pick = (label: string, hint: string, value: string, set: (v: string) => void, other: string) => {
    const p = parties.find((x) => x.id === value);
    return p ? (
      <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
        <div className="min-w-0 flex-1"><div className="text-sm text-muted-foreground">{label}</div><div className="truncate font-semibold">{p.name}</div></div>
        <button type="button" className="btn" onClick={() => set('')}>Change</button>
      </div>
    ) : (
      <Picker label={label} placeholder={hint} options={parties.filter((x) => x.id !== other).map((x) => ({ id: x.id, label: x.name, sub: x.phone ?? undefined }))} onPick={set} />
    );
  };
  const fromName = parties.find((p) => p.id === from)?.name;
  const toName = parties.find((p) => p.id === to)?.name;
  return (
    <form
      className="card grid gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ ...formObject(e.currentTarget), id, from_party_id: from, to_party_id: to });
        if (r.ok) router.replace('/payments');
      }}
    >
      <p className="text-sm text-muted-foreground sm:col-span-3">
        Use this when one party pays another party for you, for example a customer pays your supplier directly. What the first party owes you goes down, and what you owe the second party goes down. Your cash and bank do not change.
      </p>
      <div className="grid items-end gap-3 sm:col-span-3 sm:grid-cols-[1fr_auto_1fr]">
        {pick('Paid by (Party 1)', 'Who paid, e.g. your customer', from, setFrom, to)}
        <ArrowRight className="mx-auto hidden size-5 text-gold sm:block" aria-hidden />
        {pick('Paid to (Party 2)', 'Who got the money, e.g. your supplier', to, setTo, from)}
      </div>
      <TextField label="Amount ₹" name="amount" inputMode="decimal" required />
      <TextField label="Date" name="date" type="date" defaultValue={todayIST()} required />
      <TextField label="Reference (UTR / cheque no.)" name="reference" placeholder="Optional" />
      {fromName && toName && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-3">
          {fromName} pays {toName}. {fromName} owes you less; you owe {toName} less.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-gold font-semibold" disabled={save.state === 'saving' || !from || !to}>Save transfer</button>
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
