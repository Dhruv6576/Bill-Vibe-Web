'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { PhotoPicker, uploadProofs } from '@/components/ProofButton';
import { saveCashSale, saveExpense, savePayment, saveTransfer, updateExpense } from '@/app/(app)/payments/actions';
import { formObject, TextField } from '@/components/fields';
import { Picker } from '@/components/Picker';
import { Balance } from '@/components/Balance';
import { SaveStatus } from '@/components/SaveStatus';
import { SHOP_TONE, shopLabel } from '@/components/Shop';
import { useT } from '@/components/I18n';
import { k } from '@/lib/i18n';
import { todayIST } from '@/lib/fy';
import { formatINR, groupINR, moneyTyping, rupeesToPaise } from '@/lib/gst';
import type { Business, Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { offlineFirst } from '@/lib/outbox';

const MODES = [['cash', k('Cash')], ['upi', 'UPI'], ['bank', k('Bank transfer')], ['cheque', k('Cheque')]] as const;

function ModeSelect({ label = k('Paid by'), defaultValue = 'cash' }: { label?: string; defaultValue?: string }) {
  const t = useT();
  return (
    <label className="field">
      <span>{t(label)}</span>
      <select name="mode" defaultValue={defaultValue}>{MODES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select>
    </label>
  );
}

type Shop = Pick<Business, 'id' | 'name' | 'short_name'>;

// Written out in full so Tailwind generates them (same colours as SHOP_TONE).
const PICKED: Record<number, string> = {
  1: 'has-checked:bg-gold/15 has-checked:text-gold',
  2: 'has-checked:bg-sky-500/15 has-checked:text-sky-700 dark:has-checked:text-sky-300',
};

/** Shop pills for one-shop entries (expense, cash sale, worker pay). Sends shop_id. */
export function ShopSelect({ shops, defaultShop = 1 }: { shops: Shop[]; defaultShop?: number }) {
  const t = useT();
  if (shops.length === 1) return <input type="hidden" name="shop_id" value={shops[0].id} />;
  return (
    <fieldset>
      <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">{t('Shop')}</legend>
      <div className="flex gap-2">
        {shops.map((s) => (
          <label key={s.id} className={`flex min-h-11 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-semibold text-muted-foreground has-checked:border-current ${PICKED[s.id] ?? PICKED[1]}`}>
            <input type="radio" name="shop_id" value={s.id} defaultChecked={s.id === defaultShop} className="sr-only" />{shopLabel(s)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const toPaise = (v: string) => { const p = rupeesToPaise(v || '0'); return Number.isFinite(p) ? p : 0; };

/** What a party owes each shop (balance, positive = they owe us) and their oldest unpaid bill there. Key "partyId:shopId". */
export type PartyDues = Record<string, { balance: number; oldest: string | null }>;

export function PaymentForm({ parties, defaults, shops, dues }: {
  parties: Party[]; defaults: { party?: string; direction?: string; invoice?: string; purchase?: string; shop?: string };
  shops: Shop[]; dues: PartyDues;
}) {
  const router = useRouter();
  const t = useT();
  // With no internet the payment is kept on the phone and uploads later (src/lib/outbox.ts).
  const offline = useMemo(() => offlineFirst('payment', savePayment, (i) => ({
    title: `${i.direction === 'out' ? '−' : '+'} ${parties.find((p) => p.id === i.party_id)?.name ?? ''}`,
    amount: toPaise(i.amount_1) + toPaise(i.amount_2),
  })), [parties]);
  const save = useSave(offline);
  const [ids, setIds] = useState(() => [crypto.randomUUID(), crypto.randomUUID()]); // same ids on retry = no duplicate payment
  const [partyId, setPartyId] = useState(defaults.party ?? '');
  const [direction, setDirection] = useState<'in' | 'out'>(defaults.direction === 'out' ? 'out' : 'in');
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const party = parties.find((p) => p.id === partyId);
  // Against one bill: only that bill's shop. Otherwise both shops, H&D (shop 2) first: most payments go there,
  // so Shree Hari stays faded until it is used.
  const fixedShop = (defaults.invoice || defaults.purchase) && defaults.shop ? Number(defaults.shop) : null;
  const shown = fixedShop ? shops.filter((s) => s.id === fixedShop) : [...shops].sort((a, b) => b.id - a.id);
  const main = shown[0]?.id;
  const owed = (shop: number) => {
    const b = dues[`${partyId}:${shop}`]?.balance ?? 0;
    return Math.max(0, direction === 'in' ? b : -b);
  };
  const sum = shown.reduce((acc, s) => acc + toPaise(amounts[s.id] ?? ''), 0);
  return (
    <form
      data-offline-ok
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id: ids[0], id2: ids[1], amount_1: amounts[1] ?? '', amount_2: amounts[2] ?? '' });
        if (!r.ok) return;
        if (r.data.queued) {
          if (photos.length) toast.warning(t('Photos need internet. Add them from the 📎 after it uploads.'));
          form.reset(); setPartyId(''); setAmounts({}); setPhotos([]); setIds([crypto.randomUUID(), crypto.randomUUID()]);
          return;
        }
        if (photos.length) {
          // The payment is saved; a failed photo only needs re-adding from the 📎 on the payment.
          setUploading(true);
          const err = await uploadProofs('payment', r.data.ids[0], photos);
          setUploading(false);
          if (err) toast.error(t('Payment saved, but the photo was not: {why}. Add it again from the 📎 on the payment.', { why: err }));
        }
        router.replace(`/payments?receipt=${r.data.ids.join(',')}`);
      }}
    >
      <fieldset className="sm:col-span-3">
        <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">{t('Type')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['in', k('Money received'), k('from party'), 'has-checked:border-receive has-checked:bg-receive-soft has-checked:text-receive'],
            ['out', k('Money paid'), k('to party'), 'has-checked:border-pay has-checked:bg-pay-soft has-checked:text-pay']] as const).map(([v, label, hint, on]) => (
            <label key={v} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 ${on}`}>
              <input type="radio" name="direction" value={v} checked={direction === v} onChange={() => { setDirection(v); setAmounts({}); }} className="size-5 accent-primary" />
              <span><span className="block font-semibold">{t(label)}</span><span className="text-sm opacity-80">{t(hint)}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-3">
        <input type="hidden" name="party_id" value={partyId} />
        {party ? (
          <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
            <div className="min-w-0 flex-1"><div className="text-sm text-muted-foreground">{t('Party')}</div><div className="font-semibold">{party.name}</div>{party.balance_paise !== undefined && <div className="text-sm"><Balance paise={party.balance_paise} /></div>}</div>
            <button type="button" className="btn" onClick={() => setPartyId('')}>{t('Change')}</button>
          </div>
        ) : (
          <Picker label={t('Party')} placeholder={t('Search party name')} options={parties.map((p) => ({ id: p.id, label: p.name, sub: p.phone ?? undefined, amount: p.balance_paise }))} onPick={(id) => { setPartyId(id); setAmounts({}); }} />
        )}
      </div>
      {shown.map((s) => (
        <label key={s.id} className={`field ${s.id !== main && !amounts[s.id] ? 'opacity-45 transition-opacity focus-within:opacity-100 hover:opacity-80' : ''}`}>
          <span className="flex items-center gap-1.5"><span className={`chip ${SHOP_TONE[s.id]}`}>{shopLabel(s)}</span>₹</span>
          <input inputMode="decimal" value={amounts[s.id] ?? ''} required={shown.length === 1} autoFocus={s.id === main && !!party}
            placeholder={s.id === main ? undefined : t('Only if paid to this shop')}
            onChange={(e) => setAmounts({ ...amounts, [s.id]: groupINR(e.target.value) })} />
          {party && <span className="mt-1 text-xs text-muted-foreground">{owed(s.id) ? `${direction === 'in' ? t('Owes you') : t('You owe')} ${formatINR(owed(s.id))}` : t('Nothing due')}</span>}
        </label>
      ))}
      <ModeSelect />
      <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
      <TextField label={t('Reference (UTR / cheque no.)')} name="reference" placeholder={t('Optional')} />
      <div className="sm:col-span-3"><TextField label={t('Note')} name="note" placeholder={t('Optional, e.g. advance for Diwali order')} /></div>
      <div className="sm:col-span-3">
        <PhotoPicker photos={photos} onChange={setPhotos} label={t('Add proof photo (cheque, UPI screenshot)')} />
      </div>
      <input type="hidden" name="invoice_id" value={defaults.invoice ?? ''} />
      <input type="hidden" name="purchase_id" value={defaults.purchase ?? ''} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving' || uploading || !partyId || sum <= 0}>{uploading ? t('Saving photo…') : t('Save payment')}{sum > 0 ? ` ${formatINR(sum)}` : ''}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

/** Party 1 pays Party 2 directly. Both balances go down; our cash and bank are not touched. */
export function TransferForm({ parties, defaults, shops }: { parties: Party[]; defaults: { from?: string }; shops: Shop[] }) {
  const router = useRouter();
  const t = useT();
  const save = useSave(saveTransfer);
  const [id] = useState(() => crypto.randomUUID());
  const [from, setFrom] = useState(defaults.from ?? '');
  const [to, setTo] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const pick = (label: string, hint: string, value: string, set: (v: string) => void, other: string) => {
    const p = parties.find((x) => x.id === value);
    return p ? (
      <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
        <div className="min-w-0 flex-1"><div className="text-sm text-muted-foreground">{label}</div><div className="truncate font-semibold">{p.name}</div>{p.balance_paise !== undefined && <div className="text-sm"><Balance paise={p.balance_paise} /></div>}</div>
        <button type="button" className="btn" onClick={() => set('')}>{t('Change')}</button>
      </div>
    ) : (
      <Picker label={label} placeholder={hint} options={parties.filter((x) => x.id !== other).map((x) => ({ id: x.id, label: x.name, sub: x.phone ?? undefined, amount: x.balance_paise }))} onPick={set} />
    );
  };
  const fromName = parties.find((p) => p.id === from)?.name;
  const toName = parties.find((p) => p.id === to)?.name;
  return (
    <form
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save.run({ ...formObject(e.currentTarget), id, from_party_id: from, to_party_id: to });
        if (!r.ok) return;
        if (photos.length && r.data.paymentId) {
          setUploading(true);
          const err = await uploadProofs('payment', r.data.paymentId, photos);
          setUploading(false);
          if (err) toast.error(t('Payment saved, but the photo was not: {why}. Add it again from the 📎 on the payment.', { why: err }));
        }
        router.replace('/payments');
      }}
    >
      <p className="text-sm text-muted-foreground sm:col-span-3">
        {t('Use this when one party pays another party for you, for example a customer pays your supplier directly. What the first party owes you goes down, and what you owe the second party goes down. Your cash and bank do not change.')}
      </p>
      <div className="grid items-end gap-3 sm:col-span-3 sm:grid-cols-[1fr_auto_1fr]">
        {pick(t('Paid by (Party 1)'), t('Who paid, e.g. your customer'), from, setFrom, to)}
        <ArrowRight className="mx-auto hidden size-5 text-gold sm:block" aria-hidden />
        {pick(t('Paid to (Party 2)'), t('Who got the money, e.g. your supplier'), to, setTo, from)}
      </div>
      {/* Party transfers are always booked under H&D (shop 2). */}
      <input type="hidden" name="shop_id" value={shops.some((x) => x.id === 2) ? 2 : 1} />
      <TextField label={t('Amount ₹')} name="amount" inputMode="decimal" onChange={moneyTyping} required />
      <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
      <TextField label={t('Reference (UTR / cheque no.)')} name="reference" placeholder={t('Optional')} />
      <div className="sm:col-span-3"><TextField label={t('Note')} name="note" placeholder={t('Optional, e.g. advance for Diwali order')} /></div>
      <div className="sm:col-span-3">
        <PhotoPicker photos={photos} onChange={setPhotos} label={t('Add proof photo (cheque, UPI screenshot)')} />
      </div>
      {fromName && toName && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-3">
          {t('{from} pays {to}. {from} owes you less; you owe {to} less.', { from: fromName, to: toName })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-gold font-semibold" disabled={save.state === 'saving' || uploading || !from || !to}>{uploading ? t('Saving photo…') : t('Save transfer')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

/** Saved expense being edited (the form then saves changes to it instead of adding a new one). */
export type ExpenseEdit = { id: string; shop_id: number; date: string; category: string; amount_paise: number; mode: string; note: string | null };

export function ExpenseForm({ categories, shops, expense }: { categories: string[]; shops: Shop[]; expense?: ExpenseEdit }) {
  const t = useT();
  const router = useRouter();
  const offline = useMemo(() => offlineFirst('expense', saveExpense, (i) => ({ title: i.category, amount: toPaise(i.amount) })), []);
  const save = useSave(expense ? updateExpense : offline);
  const [newId, setId] = useState(() => crypto.randomUUID()); // new id only after a successful save
  const id = expense?.id ?? newId;
  return (
    <form
      data-offline-ok
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id });
        if (!r.ok) return;
        if (expense) { router.replace(`/expenses?month=${formObject(form).date.slice(0, 7)}`); return; }
        form.reset(); setId(crypto.randomUUID());
      }}
    >
      <label className="field">
        <span>{t('Category')}</span>
        <input name="category" list="expense-categories" required placeholder="e.g. Electricity" defaultValue={expense?.category} />
        <datalist id="expense-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <TextField label={t('Amount ₹')} name="amount" inputMode="decimal" onChange={moneyTyping} required defaultValue={expense ? groupINR(String(Number(expense.amount_paise) / 100)) : undefined} />
      <TextField label={t('Date')} name="date" type="date" defaultValue={expense?.date ?? todayIST()} required />
      <ModeSelect defaultValue={expense?.mode} />
      <TextField label={t('Note')} name="note" placeholder={t('Optional')} defaultValue={expense?.note ?? ''} />
      <div className="sm:col-span-2"><ShopSelect shops={shops} defaultShop={expense?.shop_id ?? 2} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving'}>{expense ? t('Save changes') : t('Save expense')}</button>
        {expense && <button type="button" className="btn btn-quiet" onClick={() => router.replace('/expenses')}>{t('Cancel')}</button>}
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

/** Money from a one-time customer (not a party): amount, how paid, note, shop, optional photo. Stock does not change. */
/** Item for a cash sale: name, unit and normal sale rate. */
export type SaleItem = { id: string; name: string; unit: string; sale_rate_paise: number };

export function CashSaleForm({ shops, items = [] }: { shops: Shop[]; items?: SaleItem[] }) {
  const t = useT();
  const offline = useMemo(() => offlineFirst('cash_sale', saveCashSale, (i) => {
    const it = items.find((x) => x.id === i.item_id);
    return { title: it ? `${it.name} × ${i.qty} ${it.unit}` : i.note || 'Cash sale', amount: toPaise(i.amount) };
  }), [items]);
  const save = useSave(offline);
  const [id, setId] = useState(() => crypto.randomUUID()); // new id only after a successful save
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  // Product, quantity and amount: picking a product and quantity fills the amount at its sale rate (still editable).
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('');
  const [amount, setAmount] = useState('');
  const item = items.find((i) => i.id === itemId);
  const fill = (iid: string, q: string) => {
    const it = items.find((i) => i.id === iid);
    const n = Number(q);
    if (it && n > 0 && it.sale_rate_paise) setAmount(groupINR(String(Math.round(n * Number(it.sale_rate_paise)) / 100)));
  };
  return (
    <form
      data-offline-ok
      className="card grid grid-cols-1 gap-4 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const r = await save.run({ ...formObject(form), id, item_id: itemId, qty: itemId ? qty : '', amount });
        if (!r.ok) return;
        if (photos.length && r.data.queued) toast.warning(t('Photos need internet. Add them from the 📎 after it uploads.'));
        else if (photos.length) {
          setUploading(true);
          const err = await uploadProofs('cash_sale', r.data.id, photos);
          setUploading(false);
          if (err) toast.error(t('Cash sale saved, but the photo was not: {why}. Add it again from the 📎 on the sale.', { why: err }));
        }
        form.reset(); setPhotos([]); setItemId(''); setQty(''); setAmount(''); setId(crypto.randomUUID());
      }}
    >
      <label className="field sm:col-span-2">
        <span>{t('Product sold (optional)')}</span>
        <select value={itemId} onChange={(e) => { setItemId(e.target.value); fill(e.target.value, qty || '1'); if (!qty && e.target.value) setQty('1'); }}>
          <option value="">{t('No product, money only')}</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}{i.sale_rate_paise ? ` · ${formatINR(Number(i.sale_rate_paise))}` : ''}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{t('Quantity')}{item ? ` (${item.unit})` : ''}</span>
        <input inputMode="decimal" value={qty} disabled={!itemId} required={!!itemId} onChange={(e) => { setQty(e.target.value); fill(itemId, e.target.value); }} />
      </label>
      <label className="field">
        <span>{t('Amount ₹')}</span>
        <input inputMode="decimal" value={amount} required onChange={(e) => setAmount(groupINR(e.target.value))} />
        {item && Number(qty) > 0 && <span className="mt-1 text-xs text-muted-foreground">{t('{rate} each', { rate: formatINR(Math.round(rupeesToPaise(amount || '0') / Number(qty))) })}</span>}
      </label>
      <ModeSelect label={k('Received by')} />
      <TextField label={t('Date')} name="date" type="date" defaultValue={todayIST()} required />
      <div className="sm:col-span-3"><TextField label={t('Note')} name="note" placeholder={t('e.g. 2 SMPS 12V 2A, walk-in customer')} /></div>
      <ShopSelect shops={shops} defaultShop={2} />
      <div className="sm:col-span-2 sm:self-end">
        <PhotoPicker photos={photos} onChange={setPhotos} label={t('Add photo (optional)')} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={save.state === 'saving' || uploading}>{uploading ? t('Saving photo…') : t('Save cash sale')}</button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}
