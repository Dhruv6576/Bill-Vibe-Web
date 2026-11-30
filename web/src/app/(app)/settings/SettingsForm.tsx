'use client';

import { useState } from 'react';
import { formObject, StateSelect, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { stateFromGstin } from '@/lib/states';
import type { Business } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { saveBusiness, uploadAsset } from './actions';

export function SettingsForm({ initial, logoUrl, signatureUrl }: { initial: Business | null; logoUrl?: string; signatureUrl?: string }) {
  const save = useSave(saveBusiness);
  const [stateCode, setStateCode] = useState(initial?.state_code ?? '');
  const b = initial;

  return (
    <div className="space-y-6">
      {!b && <p className="card border-blue-300 bg-blue-50">Fill your business details to start billing.</p>}
      <form
        className="card grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); save.run(formObject(e.currentTarget)); }}
      >
        <h2 className="text-lg font-bold sm:col-span-2">Business details</h2>
        <TextField label="Business name" name="name" defaultValue={b?.name} required />
        <TextField label="GSTIN" name="gstin" defaultValue={b?.gstin ?? ''} maxLength={15}
          onBlur={(e) => { const s = stateFromGstin(e.target.value); if (s) setStateCode(s); }} />
        <TextField label="Address" name="address" defaultValue={b?.address ?? ''} />
        <TextField label="City" name="city" defaultValue={b?.city ?? ''} />
        <StateSelect key={stateCode} defaultValue={stateCode} />
        <TextField label="Pincode" name="pincode" defaultValue={b?.pincode ?? ''} inputMode="numeric" />
        <TextField label="PAN" name="pan" defaultValue={b?.pan ?? ''} />
        <TextField label="Phone" name="phone" defaultValue={b?.phone ?? ''} inputMode="tel" />
        <TextField label="Email" name="email" defaultValue={b?.email ?? ''} type="email" />

        <h2 className="mt-2 text-lg font-bold sm:col-span-2">Bank and UPI (printed on invoice)</h2>
        <TextField label="Bank name" name="bank_name" defaultValue={b?.bank_name ?? ''} />
        <TextField label="Account name" name="account_name" defaultValue={b?.account_name ?? ''} />
        <TextField label="Account number" name="account_number" defaultValue={b?.account_number ?? ''} />
        <TextField label="IFSC" name="ifsc" defaultValue={b?.ifsc ?? ''} />
        <TextField label="UPI ID" name="upi_id" defaultValue={b?.upi_id ?? ''} />

        <h2 className="mt-2 text-lg font-bold sm:col-span-2">Invoice</h2>
        <TextField label="Invoice number prefix" name="invoice_prefix" defaultValue={b?.invoice_prefix ?? 'INV'} required />
        <label className="field sm:col-span-2">
          <span>Terms and conditions</span>
          <textarea name="terms" rows={3} defaultValue={b?.terms ?? ''} />
        </label>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary" disabled={save.state === 'saving'}>Save details</button>
          <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
        </div>
      </form>

      {b && (
        <div className="grid gap-4 sm:grid-cols-2">
          <ImageUpload kind="logo" label="Logo" url={logoUrl} />
          <ImageUpload kind="signature" label="Signature" url={signatureUrl} />
        </div>
      )}
    </div>
  );
}

function ImageUpload({ kind, label, url }: { kind: 'logo' | 'signature'; label: string; url?: string }) {
  const upload = useSave(uploadAsset);
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); upload.run(new FormData(e.currentTarget)); }}>
      <h2 className="text-lg font-bold">{label}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, not optimisable */}
      {url && <img src={url} alt={label} className="max-h-24" />}
      <input type="hidden" name="kind" value={kind} />
      <input type="file" name="file" accept="image/png,image/jpeg" required />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={upload.state === 'saving'}>Upload</button>
        <SaveStatus state={upload.state} error={upload.error} onRetry={upload.retry} />
      </div>
    </form>
  );
}
