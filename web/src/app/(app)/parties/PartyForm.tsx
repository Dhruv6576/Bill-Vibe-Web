'use client';

import { useRouter } from 'next/navigation';
import { groupINR, moneyTyping } from '@/lib/gst';
import { useRef, useState } from 'react';
import { BadgeCheck, LoaderCircle, Search, TriangleAlert } from 'lucide-react';
import { formObject, StateSelect, TextField } from '@/components/fields';
import { SaveStatus } from '@/components/SaveStatus';
import { isValidGstin, stateFromGstin } from '@/lib/states';
import { todayIST } from '@/lib/fy';
import type { Business, Party } from '@/lib/types';
import { shopLabel } from '@/components/Shop';
import { useSave } from '@/lib/useSave';
import { type GstinInfo, lookupGstin, saveParty } from './actions';
import { useT } from '@/components/I18n';

/** One opening balance per shop: shop 1 uses opening/opening_side, shop 2 opening_2/opening_2_side. */
export function PartyForm({ party, shops = [] }: { party?: Party; shops?: Pick<Business, 'id' | 'name' | 'short_name'>[] }) {
  const t = useT();
  const router = useRouter();
  const save = useSave(saveParty);
  const [id] = useState(() => party?.id ?? crypto.randomUUID());
  const [stateCode, setStateCode] = useState(party?.state_code ?? '');
  const formRef = useRef<HTMLFormElement>(null);
  const [gst, setGst] = useState<{ busy?: boolean; info?: GstinInfo; error?: string; asked?: string }>({});

  // GSTIN lookup: fills name, address and state. A new party gets every field; an existing one only its empty fields.
  const fetchGstin = async (raw: string) => {
    const g = raw.trim().toUpperCase();
    if (!g || gst.busy) return;
    setGst({ busy: true, asked: g });
    const r = await lookupGstin(g);
    if (!r.ok) return setGst({ error: r.error, asked: g });
    const form = formRef.current;
    const put = (name: string, value: string) => {
      const el = form?.elements.namedItem(name) as HTMLInputElement | null;
      if (el && value && (!party || !el.value.trim())) el.value = value;
    };
    put('name', r.data.tradeName || r.data.legalName);
    put('address', r.data.address);
    if (r.data.stateCode && r.data.stateCode !== '00') setStateCode(r.data.stateCode);
    setGst({ info: r.data, asked: g });
  };

  return (
    <form
      ref={formRef}
      className="card grid grid-cols-1 gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ id, input: formObject(e.currentTarget) });
        if (r.ok && !party) router.push(`/parties/${r.data.id}`);
      }}
    >
      <div className="sm:col-span-2 space-y-2">
        <label className="field">
          <span>{t('GSTIN (leave blank if none)')}</span>
          <span className="flex gap-2">
            <input name="gstin" autoFocus={!party} defaultValue={party?.gstin ?? ''} maxLength={15} autoCapitalize="characters" className="min-w-0 flex-1 uppercase"
              onChange={(e) => { const g = e.target.value.trim().toUpperCase(); if (g.length === 15 && isValidGstin(g) && g !== gst.asked) fetchGstin(g); }}
              onBlur={(e) => { const s = stateFromGstin(e.target.value); if (s) setStateCode(s); }} />
            <button type="button" className="btn shrink-0" disabled={gst.busy}
              onClick={(e) => fetchGstin(((e.currentTarget.form?.elements.namedItem('gstin') as HTMLInputElement | null)?.value) ?? '')}>
              {gst.busy ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Search aria-hidden />}{t('Fetch details')}
            </button>
          </span>
          <small className="text-xs text-muted-foreground">{t('Type the full GSTIN: name, address and state fill in by themselves.')}</small>
        </label>
        {gst.error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-pay-soft p-3 text-sm text-pay"><TriangleAlert className="size-4 shrink-0" aria-hidden />{gst.error}</p>}
        {gst.info && (
          <div role="status" className={`rounded-xl border p-3 text-sm ${gst.info.status === 'Active' ? 'border-receive/40 bg-receive-soft' : 'border-pay/40 bg-pay-soft'}`}>
            <div className={`flex items-center gap-1.5 font-semibold ${gst.info.status === 'Active' ? 'text-receive' : 'text-pay'}`}>
              {gst.info.status === 'Active' ? <BadgeCheck className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
              {gst.info.status === 'Active' ? t('GSTIN verified: active') : t('GSTIN status: {status}', { status: gst.info.status || '?' })}
            </div>
            <div className="mt-1 font-semibold text-foreground">{gst.info.legalName}{gst.info.tradeName && gst.info.tradeName !== gst.info.legalName ? ` (${gst.info.tradeName})` : ''}</div>
            <div className="text-muted-foreground">{gst.info.address}</div>
            {party && <div className="mt-1 text-xs text-muted-foreground">{t('Only empty boxes were filled. Change the others by hand if needed.')}</div>}
          </div>
        )}
      </div>
      <TextField label={t('Party name')} name="name" defaultValue={party?.name} required />
      <label className="field">
        <span>{t('Name shown to other parties')}</span>
        <input name="nickname" defaultValue={party?.nickname ?? ''} placeholder={t('Optional')} />
        <small className="text-xs text-muted-foreground">{t('When another party pays them (party to party), statements you share show this name instead of the real one.')}</small>
      </label>
      <label className="field">
        <span>{t('Type')}</span>
        <select name="kind" defaultValue={party?.kind ?? 'customer'}>
          <option value="customer">{t('Customer (buys from us)')}</option>
          <option value="supplier">{t('Supplier (we buy from)')}</option>
          <option value="both">{t('Both')}</option>
        </select>
      </label>
      <StateSelect key={stateCode} defaultValue={stateCode} />
      <TextField label={t('Phone')} name="phone" defaultValue={party?.phone ?? ''} inputMode="tel" />
      <TextField label={t('Address')} name="address" defaultValue={party?.address ?? ''} />
      {(shops.length > 1 ? shops.slice(0, 2) : [null]).map((s, i) => {
        const opening = Number((i === 0 ? party?.opening_balance_paise : party?.opening_balance_2_paise) ?? 0);
        const suffix = i === 0 ? '' : '_2';
        const date = (i === 0 ? party?.opening_date : party?.opening_date_2) ?? todayIST();
        return (
          <fieldset key={i} className="grid gap-4 rounded-xl border border-border p-3 sm:col-span-2 sm:grid-cols-2">
            {s && <legend className="px-1 text-sm font-semibold">{t('Opening balance in {shop}', { shop: shopLabel(s) })}</legend>}
            <TextField label={t('Opening balance ₹')} name={`opening${suffix}`} defaultValue={opening ? groupINR(String(Math.abs(opening) / 100)) : ''} inputMode="decimal" placeholder="0"
              onChange={(e) => {
                moneyTyping(e);
                // A changed opening amount is dated today; the date box can still be changed after.
                const d = e.currentTarget.form?.elements.namedItem(`opening_date${suffix}`) as HTMLInputElement | null;
                if (d) d.value = todayIST();
              }} />
            <label className="field">
              <span>{t('Opening balance is')}</span>
              <select name={`opening${suffix}_side`} defaultValue={opening < 0 ? 'pay' : 'receive'}>
                <option value="receive">{t('They owe us (to receive)')}</option>
                <option value="pay">{t('We owe them (to pay)')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('Opening balance date')}</span>
              <input type="date" name={`opening_date${suffix}`} defaultValue={date} />
            </label>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{party ? t('Save changes') : t('Add party')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
