'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formObject, StateSelect, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { stateFromGstin } from '@/lib/states';
import type { Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { saveParty } from './actions';

export function PartyForm({ party }: { party?: Party }) {
  const router = useRouter();
  const save = useSave(saveParty);
  const [id] = useState(() => party?.id ?? crypto.randomUUID());
  const [stateCode, setStateCode] = useState(party?.state_code ?? '');
  const opening = party?.opening_balance_paise ?? 0;

  return (
    <form
      className="card grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ id, input: formObject(e.currentTarget) });
        if (r.ok && !party) router.push(`/parties/${r.data.id}`);
      }}
    >
      <TextField label="Party name" name="name" defaultValue={party?.name} required autoFocus={!party} />
      <label className="field">
        <span>Type</span>
        <select name="kind" defaultValue={party?.kind ?? 'customer'}>
          <option value="customer">Customer (buys from us)</option>
          <option value="supplier">Supplier (we buy from)</option>
          <option value="both">Both</option>
        </select>
      </label>
      <TextField label="GSTIN (leave blank if none)" name="gstin" defaultValue={party?.gstin ?? ''} maxLength={15}
        onBlur={(e) => { const s = stateFromGstin(e.target.value); if (s) setStateCode(s); }} />
      <StateSelect key={stateCode} defaultValue={stateCode} />
      <TextField label="Phone" name="phone" defaultValue={party?.phone ?? ''} inputMode="tel" />
      <TextField label="Address" name="address" defaultValue={party?.address ?? ''} />
      <TextField label="Opening balance ₹" name="opening" defaultValue={opening ? (Math.abs(opening) / 100).toFixed(2) : ''} inputMode="decimal" />
      <label className="field">
        <span>Opening balance is</span>
        <select name="opening_side" defaultValue={opening < 0 ? 'pay' : 'receive'}>
          <option value="receive">They owe us (to receive)</option>
          <option value="pay">We owe them (to pay)</option>
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{party ? 'Save changes' : 'Add party'}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
