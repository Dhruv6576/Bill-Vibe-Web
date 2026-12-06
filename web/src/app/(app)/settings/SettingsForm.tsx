'use client';

import { useState } from 'react';
import { formObject, StateSelect, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { stateFromGstin } from '@/lib/states';
import type { Business } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { saveBusiness, uploadAsset } from './actions';
import { useT } from '@/components/I18n';

export function SettingsForm({ shop, initial, logoUrl, signatureUrl }: { shop: number; initial: Business | null; logoUrl?: string; signatureUrl?: string }) {
  const t = useT();
  const save = useSave(saveBusiness);
  const [stateCode, setStateCode] = useState(initial?.state_code ?? '');
  const b = initial;

  return (
    <div className="space-y-4">
      {!b && <p className="rounded-xl border border-primary/30 bg-primary/5 p-4 font-medium text-primary">{t('Fill in your business details to start billing.')}</p>}
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.run(formObject(e.currentTarget)); }}>
        <input type="hidden" name="shop" value={shop} />
        <Group title={t('Business')} hint={t('Printed at the top of every invoice.')}>
          <TextField label={t('Business name')} name="name" defaultValue={b?.name} required />
          <TextField label={t('Short name (on tags)')} name="short_name" defaultValue={b?.short_name ?? ''} placeholder="e.g. Shree Hari" />
          <TextField label={t('Tagline')} name="tagline" defaultValue={b?.tagline ?? ''} placeholder="e.g. All Type SMPS Manufacturer" />
          {b?.gst_registered === false
            ? <><input type="hidden" name="gstin" value="" /><p className="self-end pb-3 text-sm text-muted-foreground">{t('No GSTIN: this shop\'s bills carry no GST.')}</p></>
            : <TextField label="GSTIN" name="gstin" defaultValue={b?.gstin ?? ''} maxLength={15}
                onBlur={(e) => { const s = stateFromGstin(e.target.value); if (s) setStateCode(s); }} />}
          <TextField label="PAN" name="pan" defaultValue={b?.pan ?? ''} />
          <TextField label={t('Contact person')} name="contact_person" defaultValue={b?.contact_person ?? ''} />
          <TextField label={t('Phone')} name="phone" defaultValue={b?.phone ?? ''} inputMode="tel" />
          <TextField label={t('Email')} name="email" defaultValue={b?.email ?? ''} type="email" />
        </Group>

        <Group title={t('Address')}>
          <div className="sm:col-span-2"><TextField label={t('Address')} name="address" defaultValue={b?.address ?? ''} /></div>
          <TextField label={t('City')} name="city" defaultValue={b?.city ?? ''} />
          <TextField label={t('Pincode')} name="pincode" defaultValue={b?.pincode ?? ''} inputMode="numeric" />
          <StateSelect key={stateCode} defaultValue={stateCode} />
        </Group>

        <Group title={t('Bank and UPI')} hint={t('Printed on the invoice with a UPI QR code so customers can pay.')}>
          <TextField label={t('Bank name')} name="bank_name" defaultValue={b?.bank_name ?? ''} />
          <TextField label={t('Account name')} name="account_name" defaultValue={b?.account_name ?? ''} />
          <TextField label={t('Account number')} name="account_number" defaultValue={b?.account_number ?? ''} inputMode="numeric" />
          <TextField label="IFSC" name="ifsc" defaultValue={b?.ifsc ?? ''} />
          <TextField label={t('UPI ID')} name="upi_id" defaultValue={b?.upi_id ?? ''} placeholder="e.g. name@okaxis" />
        </Group>

        <Group title={t('Invoice')}>
          <TextField label={t('Invoice number prefix')} name="invoice_prefix" defaultValue={b?.invoice_prefix ?? 'INV'} required />
          <p className="self-end pb-3 text-sm text-muted-foreground">{t('Numbers look like')} {b?.invoice_prefix ?? 'INV'}/2026-27/0001 and restart every April.</p>
          <label className="field sm:col-span-2">
            <span>{t('Terms and conditions')}</span>
            <textarea name="terms" rows={4} defaultValue={b?.terms ?? ''} />
          </label>
        </Group>

        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-lg shadow-black/30 md:bottom-4">
          <button className="btn btn-primary" disabled={save.state === 'saving'}>{t('Save details')}</button>
          <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
        </div>
      </form>

      {b && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ImageUpload shop={shop} kind="logo" label={t('Logo')} url={logoUrl} />
          <ImageUpload shop={shop} kind="signature" label={t('Signature')} url={signatureUrl} />
        </div>
      )}
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="card grid grid-cols-1 gap-4 sm:grid-cols-2">
      <legend className="sr-only">{title}</legend>
      <div className="sm:col-span-2">
        <h2 className="section-title">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </fieldset>
  );
}

function ImageUpload({ shop, kind, label, url }: { shop: number; kind: 'logo' | 'signature'; label: string; url?: string }) {
  const t = useT();
  const upload = useSave(uploadAsset);
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); upload.run(new FormData(e.currentTarget)); }}>
      <h2 className="section-title">{label}</h2>
      <div className="grid h-28 place-items-center rounded-lg border border-dashed border-border bg-muted/50 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, not optimisable */}
        {url ? <img src={url} alt={label} className="max-h-24 object-contain" /> : <span className="text-sm text-muted-foreground">{t('No')} {label.toLowerCase()} yet</span>}
      </div>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="shop" value={shop} />
      <input type="file" name="file" accept="image/png,image/jpeg" required className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-semibold file:text-primary" />
      <p className="text-sm text-muted-foreground">{t('PNG or JPG, under 1 MB.')}{kind === 'signature' ? ' Sign on white paper and take a clear photo.' : ''}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={upload.state === 'saving'}>{t('Upload')}</button>
        <SaveStatus state={upload.state} error={upload.error} onRetry={upload.retry} />
      </div>
    </form>
  );
}
