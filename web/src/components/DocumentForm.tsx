'use client';

import { Columns2, Eye, Package, PencilLine, TriangleAlert, X, ZoomIn, ZoomOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { InvoicePaper, PaperFrame } from '@/components/InvoicePaper';
import { Picker } from '@/components/Picker';
import { Balance } from '@/components/Balance';
import { PhotoPicker, uploadProofs } from '@/components/ProofButton';
import { toast } from 'sonner';
import { SHOP_TONE, shopLabel } from '@/components/Shop';

// Whole bill tinted in its shop's colour (gold = shop 1, blue = shop 2), so the shop is clear without scrolling up.
const SHOP_TINT: Record<number, string> = {
  1: 'border-l-4 border-gold/70 bg-gold/[0.06]',
  2: 'border-l-4 border-sky-500/70 bg-sky-500/[0.07]',
};
const SHOP_BAR: Record<number, string> = { 1: 'border-gold/60', 2: 'border-sky-500/60' };
import { useT } from '@/components/I18n';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { calcDocument, formatINR, groupINR, GST_RATES, type GstRate, rupeesToPaise } from '@/lib/gst';
import type { DocImages, DocRow, ItemWithStock, LastRates } from '@/lib/queries';
import { formatDate } from '@/lib/month';
import { addDays, daysBetween } from '@/lib/incoming';
import { parcelProblem, type Parcels, qtyIn, setQtyAuto, splitEvenly } from '@/lib/parcels';
import type { SaveResult } from '@/lib/save';
import { GST_STATES, stateName } from '@/lib/states';
import type { Business, Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';
import { rateFromTotal } from '@/lib/gst';
import { QuickItem } from '@/components/QuickItem';

type Line = {
  key: string; item_id: string; description: string; hsn: string; qty: string; unit: string;
  rate: string; discount_pct: string; gst_rate: string; itc_eligible: boolean;
};
type Form = {
  id: string; date: string; party_id: string; place_of_supply: string; supplier_bill_no: string;
  freight: string; packing: string; bill_discount: string; notes: string; lines: Line[];
  shop_id: number; show_amounts: boolean; show_bank: boolean; parcels: Parcels | null;
  /** Purchases: the day each parcel on the way should arrive. */
  arrivals: string[];
  /** Invoices: the day the money should be in ('' = none). */
  due_date: string;
  /** Invoices: number typed by hand ('' = the suggested next number). */
  seq: string;
};

const DRAFT_KEY = 'draft:invoice';
const SHOP_KEY = 'last-shop';
const rs = (p: number) => (p ? groupINR(String(p / 100)) : '');
const paise = (s: string) => { const p = rupeesToPaise(s || '0'); return Number.isFinite(p) ? p : 0; };
const num = (s: string) => { const n = Number(s); return Number.isFinite(n) ? n : 0; };
const newKey = () => crypto.randomUUID();

function fromDoc(doc: DocRow): Form {
  return {
    id: doc.id, date: doc.date, party_id: doc.party_id, place_of_supply: doc.place_of_supply ?? doc.party.state_code,
    supplier_bill_no: doc.supplier_bill_no ?? '', freight: rs(doc.freight_paise), packing: rs(doc.packing_paise),
    bill_discount: rs(doc.bill_discount_paise), notes: doc.notes ?? '',
    shop_id: doc.shop_id ?? 1, show_amounts: doc.show_amounts ?? true, show_bank: doc.show_bank ?? true, parcels: doc.parcels ?? null,
    arrivals: (doc.incoming ?? []).map((p) => p.expected_date),
    due_date: doc.due_date ?? '',
    seq: '',
    lines: doc.lines.map((l) => ({
      key: newKey(), item_id: l.item_id, description: l.description, hsn: l.hsn ?? '', qty: String(Number(l.qty)), unit: l.unit,
      rate: rs(l.rate_paise), discount_pct: String(Number(l.discount_pct)), gst_rate: String(l.gst_rate), itc_eligible: l.itc_eligible ?? true,
    })),
  };
}

const emptyForm = (party?: Party): Form => ({
  id: crypto.randomUUID(), date: todayIST(), party_id: party?.id ?? '', place_of_supply: party?.state_code ?? '',
  supplier_bill_no: '', freight: '', packing: '', bill_discount: '', notes: '', lines: [],
  shop_id: 1, show_amounts: true, show_bank: true, parcels: null, arrivals: [], due_date: '', seq: '',
});

function readDraft(key: string): Form | null {
  try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as Form) : null; } catch { return null; }
}
function writeDraft(key: string, f: Form | null) {
  try { if (f) localStorage.setItem(key, JSON.stringify(f)); else localStorage.removeItem(key); } catch { /* storage blocked: draft is a convenience only */ }
}

export function DocumentForm({ mode, parties, items: serverItems, shops, doc, copyFrom, defaultPartyId, lastRates = {}, images = {}, nextSeq = {}, save: action }: {
  images?: DocImages;
  /** Invoices: next invoice number per shop (this financial year), shown filled in. */
  nextSeq?: Record<number, number>;
  mode: 'invoice' | 'purchase';
  /** Both shops; the bill is made under one of them. */
  shops: Business[];
  parties: Party[];
  items: ItemWithStock[];
  doc?: DocRow;
  /** Start a new document with this one's party and lines (repeat order). */
  copyFrom?: DocRow;
  defaultPartyId?: string;
  /** Party price list: the last rate this party got for each item. */
  lastRates?: LastRates;
  save: (raw: unknown) => Promise<SaveResult<{ id: string }>>;
}) {
  const router = useRouter();
  const t = useT();
  const save = useSave(action);
  // Purchases: bill photos picked in the form, uploaded right after the purchase is saved.
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const useDraft = mode === 'invoice' && !doc && !copyFrom;
  const [f, setF] = useState<Form>(() => {
    if (doc) return fromDoc(doc);
    if (copyFrom) return { ...fromDoc(copyFrom), id: crypto.randomUUID(), date: todayIST(), supplier_bill_no: '' };
    return emptyForm(parties.find((p) => p.id === defaultPartyId));
  });
  const [draft, setDraft] = useState<Form | null>(null);
  // Items added from this form ("add new item") until the page reloads with them.
  const [newItems, setNewItems] = useState<ItemWithStock[]>([]);
  const items = useMemo(() => [...serverItems, ...newItems], [serverItems, newItems]);
  const [quick, setQuick] = useState<string | null>(null);
  // Line whose "total with GST" box is being typed in, with the typed text.
  const [typing, setTyping] = useState<{ key: string; text: string } | null>(null);

  // Only shop 1 open (app key): its own draft, so an unfinished bill of the other shop is neither shown nor overwritten.
  const draftKey = shops.length === 1 ? `${DRAFT_KEY}:1` : DRAFT_KEY;
  // localStorage only exists after hydration, so the draft is read in an effect.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (useDraft) setDraft(readDraft(draftKey)); }, [useDraft, draftKey]);
  useEffect(() => { if (useDraft && f.lines.length) writeDraft(draftKey, f); }, [useDraft, draftKey, f]);
  // A new bill starts in the shop used last time (localStorage only exists after hydration).
  useEffect(() => {
    if (doc) return;
    let last = 0;
    try { last = Number(localStorage.getItem(SHOP_KEY)); } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (shops.some((s) => s.id === last)) setF((x) => ({ ...x, shop_id: last }));
  }, [doc, shops]);
  const business = shops.find((s) => s.id === f.shop_id) ?? shops[0];
  const businessState = business?.state_code ?? '';
  // Invoices from a shop without GSTIN carry no GST. Purchases keep the supplier's GST.
  const noGst = mode === 'invoice' && !!business && !business.gst_registered;
  const chooseShop = (id: number) => { set({ shop_id: id }); try { localStorage.setItem(SHOP_KEY, String(id)); } catch { /* storage blocked */ } };

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const party = parties.find((p) => p.id === f.party_id);
  // On edit, this document's own quantities are already taken out of stock.
  const ownQty = useMemo(() => {
    const m = new Map<string, number>();
    if (mode === 'invoice') doc?.lines.forEach((l) => m.set(l.item_id, (m.get(l.item_id) ?? 0) + Number(l.qty)));
    return m;
  }, [doc, mode]);

  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const setLine = (key: string, patch: Partial<Line>) => setF((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const addItem = (itemId: string, fresh?: ItemWithStock) => {
    const it = fresh ?? itemById.get(itemId);
    if (!it) return;
    const rate = mode === 'invoice' ? it.sale_rate_paise : it.purchase_rate_paise;
    setF((x) => {
      const last = lastRates[`${x.party_id}:${it.id}`];
      const lines = [...x.lines, {
        key: newKey(), item_id: it.id, description: it.name, hsn: it.hsn ?? '', qty: '1', unit: it.unit,
        rate: rs(last ? last.rate_paise : Number(rate)), discount_pct: String(last?.discount_pct ?? 0), gst_rate: String(it.gst_rate), itc_eligible: true,
      }];
      return { ...x, lines, parcels: x.parcels && splitEvenly(lines.map((l) => num(l.qty)), x.parcels.length) };
    });
  };

  const interState = !!f.place_of_supply && f.place_of_supply !== businessState;
  let totals: ReturnType<typeof calcDocument> | null = null;
  let totalsError = '';
  try {
    totals = calcDocument({
      lines: f.lines.map((l) => ({ qty: num(l.qty), ratePaise: paise(l.rate), discountPct: num(l.discount_pct), gstRate: (noGst ? 0 : num(l.gst_rate)) as GstRate })),
      freightPaise: paise(f.freight), packingPaise: paise(f.packing), billDiscountPaise: paise(f.bill_discount), interState,
    });
  } catch (e) { totalsError = (e as Error).message; }

  const qtys = f.lines.map((l) => num(l.qty));
  const packing = f.parcels ? parcelProblem(qtys, f.parcels) : null;
  const missing = !f.party_id ? (mode === 'invoice' ? t('Choose the customer') : t('Choose the supplier')) : f.lines.length === 0 ? t('Add at least one item')
    : packing ? `Parcels: ${packing}` : f.arrivals.some((d) => !d) ? t('Fill the arrival date of every parcel') : '';

  // Invoice number: filled with the next number (or this invoice's own); only a changed number is sent.
  const suggestedSeq = doc ? (doc.seq ?? 0) : (nextSeq[f.shop_id] ?? 0);
  const seqText = f.seq || (suggestedSeq ? String(suggestedSeq) : '');
  const seqToSend = f.seq && Number(f.seq) !== suggestedSeq ? f.seq : '';
  const fyNow = (() => { const y = Number(f.date.slice(0, 4)), m = Number(f.date.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; })();
  const docNoPreview = seqText && business?.invoice_prefix ? `${business.invoice_prefix}/${fyNow}/${seqText.padStart(4, '0')}` : doc?.doc_no;

  const submit = async () => {
    if (missing) return;
    const r = await save.run({
      ...f,
      seq: mode === 'invoice' ? seqToSend : '',
      lines: f.lines.map((l) => ({ ...l, gst_rate: noGst ? '0' : l.gst_rate, itc_eligible: mode === 'purchase' ? l.itc_eligible : undefined })),
      parcels: mode === 'invoice' ? f.parcels : null,
      arrivals: mode === 'purchase' ? f.arrivals : [],
      due_date: mode === 'invoice' ? f.due_date : '',
    });
    if (!r.ok) return;
    if (useDraft) writeDraft(draftKey, null);
    if (photos.length) {
      // The purchase is saved; a failed photo only needs re-adding from the purchase page.
      setUploading(true);
      const err = await uploadProofs(mode, r.data.id, photos);
      setUploading(false);
      if (err) toast.error(t('Purchase saved, but the photo was not: {why}. Add it again from the purchase page.', { why: err }));
    }
    router.push(`/${mode === 'invoice' ? 'invoices' : 'purchases'}/${r.data.id}`);
  };

  const who = mode === 'invoice' ? t('Customer') : t('Supplier');
  const canPreview = mode === 'invoice' && !!business;
  const [view, setView] = useState<'form' | 'split' | 'preview'>('split');
  const [zoom, setZoom] = useState(0.62);
  const showForm = !canPreview || view !== 'preview';
  const showPaper = canPreview && view !== 'form';

  const previewDoc: DocRow = {
    id: f.id, date: f.date, party_id: f.party_id, inter_state: interState, place_of_supply: f.place_of_supply, doc_no: mode === 'invoice' ? docNoPreview : doc?.doc_no,
    status: 'active', freight_paise: paise(f.freight), packing_paise: paise(f.packing), bill_discount_paise: paise(f.bill_discount),
    taxable_paise: totals?.taxablePaise ?? 0, cgst_paise: totals?.cgst ?? 0, sgst_paise: totals?.sgst ?? 0, igst_paise: totals?.igst ?? 0,
    round_off_paise: totals?.roundOffPaise ?? 0, total_paise: totals?.totalPaise ?? 0, notes: f.notes || null,
    shop_id: f.shop_id, show_amounts: f.show_amounts, show_bank: f.show_bank, parcels: f.parcels, due_date: f.due_date || null,
    party: party as Party,
    lines: totals ? f.lines.map((l, i) => ({
      item_id: l.item_id, description: l.description, hsn: l.hsn || null, qty: num(l.qty), unit: l.unit, rate_paise: paise(l.rate),
      discount_pct: num(l.discount_pct), gst_rate: noGst ? 0 : num(l.gst_rate), taxable_paise: totals!.lines[i].taxablePaise,
      cgst_paise: totals!.lines[i].cgst, sgst_paise: totals!.lines[i].sgst, igst_paise: totals!.lines[i].igst,
    })) : [],
  };

  return (
    <div className="space-y-3">
      {canPreview && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="group" aria-label="Layout">
            {([['form', t('Form'), PencilLine], ['split', t('Split view'), Columns2], ['preview', t('Full preview'), Eye]] as const).map(([v, label, Icon]) => (
              <a key={v} href="#" aria-current={view === v ? 'true' : undefined} className={v === 'split' ? 'hidden gap-1.5 lg:inline-flex' : 'gap-1.5'}
                onClick={(e) => { e.preventDefault(); setView(v); setZoom(v === 'preview' ? 1 : 0.62); }}>
                <Icon className="size-4" />{label}
              </a>
            ))}
          </div>
          {showPaper && (
            <div className={`${view === 'split' ? 'hidden lg:flex' : 'flex'} items-center gap-1 rounded-full border bg-card p-1`}>
              <button type="button" aria-label={t('Zoom out')} className="grid size-8 place-items-center rounded-full hover:bg-hover-2" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}><ZoomOut className="size-4" /></button>
              <span className="num w-12 text-center text-xs font-semibold">{Math.round(zoom * 100)}%</span>
              <button type="button" aria-label={t('Zoom in')} className="grid size-8 place-items-center rounded-full hover:bg-hover-2" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))}><ZoomIn className="size-4" /></button>
            </div>
          )}
          <span className={`text-xs text-muted-foreground ${view === 'split' ? 'hidden lg:inline' : ''}`}>{t('The preview updates as you type.')}</span>
        </div>
      )}
      <div className={showForm && showPaper ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}>
    {/* Enter never saves the bill (it picks items and moves between boxes); only the Save button does. */}
    <form className={`min-w-0 space-y-4 rounded-2xl p-2 sm:p-3 transition-colors ${SHOP_TINT[f.shop_id] ?? SHOP_TINT[1]} ${showForm ? '' : 'hidden'}`} onSubmit={(e) => { e.preventDefault(); submit(); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      {draft && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-warn/40 bg-warn-soft p-4">
          <span className="min-w-0 flex-1 text-warn">{t('You have an unsaved invoice from before.')}</span>
          <button type="button" className="btn btn-primary" onClick={() => { setF({ ...draft, shop_id: draft.shop_id ?? 1, show_amounts: draft.show_amounts ?? true, show_bank: draft.show_bank ?? true, parcels: draft.parcels ?? null, arrivals: draft.arrivals ?? [], due_date: draft.due_date ?? '' }); setDraft(null); }}>{t('Restore it')}</button>
          <button type="button" className="btn" onClick={() => { writeDraft(draftKey, null); setDraft(null); }}>{t('Discard')}</button>
        </div>
      )}

      {/* 0. Which shop, and prices on the printed bill */}
      <section className="card flex flex-wrap items-end gap-x-6 gap-y-4">
        {shops.length > 1 && <fieldset>
          <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">{t('Shop')}</legend>
          <div className="flex gap-2">
            {shops.filter((s) => !doc || s.id === f.shop_id).map((s) => (
              <button key={s.id} type="button" disabled={!!doc && s.id !== f.shop_id} aria-pressed={f.shop_id === s.id} onClick={() => chooseShop(s.id)}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:opacity-40 ${f.shop_id === s.id ? `${SHOP_TONE[s.id]} border-current` : 'border-border text-muted-foreground hover:bg-hover-2'}`}>
                {shopLabel(s)}<span className="ml-1.5 text-xs font-normal opacity-80">{s.gst_registered ? 'GST' : t('No GST')}</span>
              </button>
            ))}
          </div>
          {doc && <p className="mt-1 text-xs text-muted-foreground">{t('A saved bill stays in its shop.')}</p>}
        </fieldset>}
        {mode === 'invoice' && (
          <label className="field w-48">
            <span>{t('Invoice number')}</span>
            <span className="flex items-center gap-1.5">
              <span className="shrink-0 text-xs text-muted-foreground">{business?.invoice_prefix}/{fyNow}/</span>
              <input inputMode="numeric" value={seqText} onChange={(e) => set({ seq: e.target.value.replace(/\D/g, '').slice(0, 6) })} className="min-w-0" />
            </span>
            <small className="text-xs text-muted-foreground">{t('Change it to use your own number.')}</small>
          </label>
        )}
        {mode === 'invoice' && (
          <fieldset>
            <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">{t('Print prices on the invoice?')}</legend>
            <div className="seg" role="group">
              {([[true, t('Yes, with prices')], [false, t('No, quantities only')]] as const).map(([v, label]) => (
                <a key={label} href="#" aria-current={f.show_amounts === v ? 'true' : undefined} onClick={(e) => { e.preventDefault(); set({ show_amounts: v }); }}>{label}</a>
              ))}
            </div>
          </fieldset>
        )}
        {mode === 'invoice' && (
          <fieldset>
            <legend className="mb-1.5 text-[0.85rem] font-medium text-muted-foreground">{t('Print bank details and UPI QR code?')}</legend>
            <div className="seg" role="group">
              {([[true, t('Yes, show them')], [false, t('No, leave them off')]] as const).map(([v, label]) => (
                <a key={label} href="#" aria-current={f.show_bank === v ? 'true' : undefined} onClick={(e) => { e.preventDefault(); set({ show_bank: v }); }}>{label}</a>
              ))}
            </div>
          </fieldset>
        )}
      </section>

      {/* 1. Who and when */}
      <section className="card space-y-4">
        {party ? (
          <div className="flex flex-wrap items-start gap-3 rounded-lg bg-muted p-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm text-muted-foreground">{who}</div>
              <div className="text-lg font-semibold">{party.name}</div>
              {party.balance_paise !== undefined && <div className="text-sm"><Balance paise={party.balance_paise} /></div>}
              {/* H&D (no GST) bills: the party's GSTIN is not shown anywhere. */}
              <div className="text-sm text-muted-foreground">{noGst ? (party.state_code ? stateName(party.state_code) : '') : <>{party.gstin ? `${t('GSTIN')} ${party.gstin}` : t('No GSTIN')}{party.state_code ? `, ${stateName(party.state_code)}` : ''}</>}</div>
            </div>
            <button type="button" className="btn" onClick={() => set({ party_id: '' })}>{t('Change')}</button>
          </div>
        ) : (
          <Picker label={who} placeholder={mode === 'invoice' ? t('Search customer name') : t('Search supplier name')} autoFocus={!doc}
            options={parties.map((p) => ({ id: p.id, label: p.name, sub: [noGst ? null : p.gstin ?? t('No GSTIN'), p.phone].filter(Boolean).join(', '), amount: p.balance_paise }))}
            onPick={(id) => { const p = parties.find((x) => x.id === id); set({ party_id: id, place_of_supply: p?.state_code ?? f.place_of_supply }); }}
            empty={<>{t('No match.')} <Link href="/parties/new" className="font-medium text-primary underline">{t('Add a new party')}</Link></>} add={<Link href="/parties/new" className="font-medium text-primary underline">{t('Add a new party')}</Link>} />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="field">
            <span>{t('Date')}</span>
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="field">
            <span>{mode === 'invoice' ? t('Place of supply') : t('Supplier state')}</span>
            <select required value={f.place_of_supply} onChange={(e) => set({ place_of_supply: e.target.value })}>
              <option value="" disabled>{t('Choose state')}</option>
              {GST_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} – {s.name}</option>)}
            </select>
          </label>
          {mode === 'purchase' ? (
            <label className="field">
              <span>{t('Supplier bill no.')}</span>
              <input value={f.supplier_bill_no} onChange={(e) => set({ supplier_bill_no: e.target.value })} />
            </label>
          ) : noGst ? (
            <div className="flex items-end text-muted-foreground sm:pb-3">{t("No GST on this shop's bills")}</div>
          ) : f.place_of_supply ? (
            <div className="flex items-end text-muted-foreground sm:pb-3">{interState ? t('IGST: other state') : t('CGST + SGST: same state')}</div>
          ) : null}
          {/* Payment due: after this day, if money is still due on this bill, Home lists it. */}
          {mode === 'invoice' && (
            <div className="flex min-w-0 flex-wrap items-end gap-3 sm:col-span-3">
              <label className="field w-36"><span>{t('Payment due in (days)')}</span>
                <input inputMode="numeric" placeholder={t('No due date')} value={f.due_date ? String(daysBetween(f.date, f.due_date)) : ''}
                  onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); set({ due_date: v === '' ? '' : addDays(f.date, Math.min(3650, num(v))) }); }} /></label>
              <label className="field w-44"><span>{t('or due date')}</span>
                <input type="date" min={f.date} value={f.due_date} onChange={(e) => set({ due_date: e.target.value })} /></label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Payment due in (days)')}>
                {[0, 15, 30, 45, 60].map((n) => {
                  const v = n ? addDays(f.date, n) : '';
                  const on = f.due_date === v;
                  return <button key={n} type="button" aria-pressed={on} onClick={() => set({ due_date: v })}
                    className={`h-9 rounded-full border px-3 text-sm font-medium ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground'}`}>{n ? t('{n} days', { n }) : t('None')}</button>;
                })}
              </div>
              <p className="w-full text-xs text-muted-foreground">{f.due_date ? t('If money is still due after {date}, Home shows this bill as not settled.', { date: formatDate(f.due_date) }) : t('Optional. Set it to get a reminder on Home when the money does not come in time.')}</p>
            </div>
          )}
        </div>
      </section>

      {/* 2. Items */}
      <section className="space-y-3">
        <h2 className="section-title">{t('Items')}</h2>
        {f.lines.map((l, idx) => {
          const it = itemById.get(l.item_id);
          const available = it ? it.stock + (ownQty.get(l.item_id) ?? 0) : 0;
          const short = mode === 'invoice' && it && num(l.qty) > available;
          return (
            <div key={l.key} className="card space-y-3">
              <div className="flex items-start gap-2">
                <span className="mt-9 grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-white">{idx + 1}</span>
                <label className="field min-w-0 flex-1">
                  <span>{t('Item')} {idx + 1}</span>
                  <input value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} required />
                </label>
                <button type="button" aria-label={`Remove item ${idx + 1}`} className="mt-7 grid size-12 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-pay-soft hover:text-pay"
                  onClick={() => setF((x) => {
                    const lines = x.lines.filter((y) => y.key !== l.key);
                    return { ...x, lines, parcels: x.parcels && lines.length ? splitEvenly(lines.map((y) => num(y.qty)), x.parcels.length) : null };
                  })}>
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <label className="field"><span>{t('Qty')} ({l.unit})</span>
                  <input inputMode="decimal" value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} required /></label>
                <label className="field"><span>{t('Rate ₹')}</span>
                  <input inputMode="decimal" value={l.rate} onChange={(e) => setLine(l.key, { rate: groupINR(e.target.value) })} required />
                  {(() => {
                    const last = lastRates[`${f.party_id}:${l.item_id}`];
                    if (!last) return null;
                    const same = paise(l.rate) === last.rate_paise;
                    return (
                      <button type="button" disabled={same} onClick={() => setLine(l.key, { rate: rs(last.rate_paise), discount_pct: String(last.discount_pct) })}
                        className={`mt-1 text-left text-xs ${same ? 'text-muted-foreground' : 'text-gold underline'}`}>
                        Last time {formatINR(last.rate_paise)}{last.discount_pct ? `, ${last.discount_pct}% off` : ''} on {formatDate(last.date)}
                      </button>
                    );
                  })()}</label>
                {noGst ? <div className="field"><span>{t('GST %')}</span><div className="flex min-h-11 items-center text-muted-foreground">{t('No GST')}</div></div> : (
                <label className="field"><span>{t('GST %')}</span>
                  <select value={l.gst_rate} onChange={(e) => setLine(l.key, { gst_rate: e.target.value })}>
                    {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                  </select></label>)}
                <label className="field"><span>{t('Disc %')}</span>
                  <input inputMode="decimal" value={l.discount_pct} onChange={(e) => setLine(l.key, { discount_pct: e.target.value })} /></label>
                {!noGst && <label className="field col-span-2 sm:col-span-1"><span>{t('HSN')}</span>
                  <input value={l.hsn} onChange={(e) => setLine(l.key, { hsn: e.target.value })} /></label>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                {mode === 'purchase' ? (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-5 accent-primary" checked={l.itc_eligible} onChange={(e) => setLine(l.key, { itc_eligible: e.target.checked })} />
                    <span>{t('GST credit (ITC)')}</span>
                  </label>
                ) : short ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-warn-soft px-2.5 py-1 text-sm text-warn">
                    <TriangleAlert className="size-4" aria-hidden />{t('Only {n} in stock. You can still save.', { n: available })}
                  </span>
                ) : <span />}
                {(() => {
                  const tl = totals?.lines[idx];
                  const gstPaise = tl ? tl.cgst + tl.sgst + tl.igst : 0;
                  const lineTotal = tl ? tl.taxablePaise + gstPaise : 0;
                  return (
                    <div className="flex flex-wrap items-end justify-end gap-3">
                      <span className="num pb-2.5 text-sm text-muted-foreground">
                        {formatINR(tl?.taxablePaise ?? 0)}{!noGst && <> + {t('GST')} {formatINR(gstPaise)}</>} =
                      </span>
                      {/* Total of this line. Type a total to work the rate out backwards (GST and discount taken off, then ÷ qty). */}
                      <label className="field w-36">
                        <span>{noGst ? t('Total ₹') : t('Total with GST ₹')}</span>
                        <input inputMode="decimal" className="num font-semibold"
                          value={typing?.key === l.key ? typing.text : lineTotal ? groupINR(String(lineTotal / 100)) : ''}
                          onFocus={() => setTyping({ key: l.key, text: lineTotal ? groupINR(String(lineTotal / 100)) : '' })}
                          onBlur={() => setTyping(null)}
                          onChange={(e) => {
                            const text = groupINR(e.target.value);
                            setTyping({ key: l.key, text });
                            const rate = rateFromTotal(paise(text), num(l.qty), noGst ? 0 : num(l.gst_rate), num(l.discount_pct));
                            if (rate !== null) setLine(l.key, { rate: rs(rate) });
                          }} />
                      </label>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}
        <div className="rounded-xl border-2 border-dashed border-primary/25 bg-card p-4">
          <Picker label={t('Add item')} placeholder={t('Search item name')} autoFocus={!!party && f.lines.length === 0 && !doc}
            options={items.map((i) => ({ id: i.id, label: i.name, sub: `${i.stock} ${i.unit} in stock` }))}
            onPick={(id) => addItem(id)}
            onCreate={(q) => setQuick(q)} createLabel={(q) => t('Add "{name}" as a new item', { name: q })}
            empty={<>{t('No match.')} <Link href="/items/new" className="font-medium text-primary underline">{t('Add a new item')}</Link></>} add={<Link href="/items/new" className="font-medium text-primary underline">{t('Add a new item')}</Link>} />
          {quick !== null && (
            <QuickItem name={quick} mode={mode} noGst={noGst} onClose={() => setQuick(null)}
              onSaved={(it) => { setNewItems((x) => [...x, it]); addItem(it.id, it); setQuick(null); }} />
          )}
        </div>
      </section>

      {/* 2b. Parcels (invoice only) */}
      {mode === 'invoice' && f.lines.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">{t('Parcels')}</h2>
          <div className="card space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="field w-40">
                <span>{t('How many parcels?')}</span>
                <input inputMode="numeric" value={f.parcels?.length ?? ''} placeholder={t('None')}
                  onChange={(e) => {
                    const n = Math.min(50, Math.floor(num(e.target.value.replace(/\D/g, ''))));
                    set({ parcels: n > 0 ? splitEvenly(qtys, n) : null });
                  }} />
              </label>
              {f.parcels && packing && (
                <button type="button" className="btn" onClick={() => set({ parcels: splitEvenly(qtys, f.parcels!.length) })}>{t('Split evenly again')}</button>
              )}
              <p className="min-w-0 flex-1 pb-2 text-sm text-muted-foreground">
                {f.parcels ? t('Pieces are split evenly. Type how many go in each parcel; the last parcel fills itself with the rest.') : t('Leave empty if you do not want parcel details printed.')}
              </p>
            </div>
            {f.parcels && (
              <div className="overflow-x-auto">
                <table className="table min-w-max text-sm">
                  <thead><tr><th>{t('Item')}</th>{f.parcels.map((_, p) => <th key={p} className="text-right"><Package className="mr-1 inline size-3.5" aria-hidden />{t('Parcel {n}', { n: p + 1 })}</th>)}<th className="text-right">{t('Packed')}</th></tr></thead>
                  <tbody>
                    {f.lines.map((l, i) => {
                      const packed = f.parcels!.reduce((s, p) => s + qtyIn(p, i + 1), 0);
                      const ok = Math.abs(packed - num(l.qty)) < 0.0005;
                      return (
                        <tr key={l.key}>
                          <td className="max-w-[200px] truncate font-medium">{i + 1}. {l.description}</td>
                          {f.parcels!.map((p, pi) => {
                            // The last parcel fills itself with what is left; the others are typed.
                            const auto = pi === f.parcels!.length - 1;
                            return (
                              <td key={pi} className="text-right">
                                <input aria-label={`${l.description} in parcel ${pi + 1}${auto ? ' (filled automatically)' : ''}`} inputMode="decimal"
                                  readOnly={auto} title={auto ? t('Filled automatically with what is left') : undefined}
                                  className={`input h-9 w-20 text-right ${auto ? 'cursor-default border-dashed bg-muted/60 text-muted-foreground' : ''}`}
                                  value={qtyIn(p, i + 1) || ''} placeholder="0"
                                  onChange={(e) => set({ parcels: setQtyAuto(f.parcels!, pi, i + 1, num(e.target.value), num(l.qty)) })} />
                              </td>
                            );
                          })}
                          <td className={`num text-right font-semibold ${ok ? 'text-receive' : 'text-pay'}`}>{+packed.toFixed(3)} / {num(l.qty)} {l.unit}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {packing && <p role="alert" className="text-sm text-pay">{packing}</p>}
          </div>
        </section>
      )}

      {/* 2c. Parcels on the way (purchase only): a reminder on the dashboard until each one is ticked as arrived */}
      {mode === 'purchase' && (
        <section className="space-y-3">
          <h2 className="section-title">{t('Parcels on the way')}</h2>
          <div className="card space-y-3">
            <label className="field w-40">
              <span>{t('How many parcels?')}</span>
              <input inputMode="numeric" value={f.arrivals.length || ''} placeholder={t('None')}
                onChange={(e) => {
                  const n = Math.min(50, Math.max(0, Math.floor(num(e.target.value))));
                  const a = f.arrivals.slice(0, n);
                  while (a.length < n) a.push(a.at(-1) ?? '');
                  set({ arrivals: a });
                }} />
            </label>
            <p className="text-sm text-muted-foreground">
              {f.arrivals.length ? t('Type in how many days it will come, or pick the date. The dashboard shows each parcel until you tick it as arrived.') : t('Leave empty if the goods already arrived.')}
            </p>
            {f.arrivals.map((d, i) => {
              const setArrival = (v: string) => set({ arrivals: f.arrivals.map((x, j) => (j === i ? v : x)) });
              return (
                <div key={i} className="flex flex-wrap items-end gap-3">
                  <span className="w-24 pb-2.5 font-medium"><Package className="mr-1 inline size-4 text-primary" aria-hidden />{t('Parcel {n}', { n: i + 1 })}</span>
                  <label className="field w-36"><span>{t('In how many days?')}</span>
                    <input inputMode="numeric" value={d ? String(daysBetween(todayIST(), d)) : ''}
                      onChange={(e) => { const v = e.target.value.trim(); setArrival(v === '' ? '' : addDays(todayIST(), num(v))); }} /></label>
                  <label className="field w-44"><span>{t('or arrival date')}</span>
                    <input type="date" value={d} onChange={(e) => setArrival(e.target.value)} /></label>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Charges */}
      <section className="space-y-3">
        <h2 className="section-title">{t('Charges and notes')}</h2>
        <div className="card grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="field"><span>{t('Freight / transport ₹')}</span>
            <input inputMode="decimal" value={f.freight} onChange={(e) => set({ freight: groupINR(e.target.value) })} /></label>
          <label className="field"><span>{t('Packing ₹')}</span>
            <input inputMode="decimal" value={f.packing} onChange={(e) => set({ packing: groupINR(e.target.value) })} /></label>
          <label className="field"><span>{t('Discount on whole bill ₹')}</span>
            <input inputMode="decimal" value={f.bill_discount} onChange={(e) => set({ bill_discount: groupINR(e.target.value) })} /></label>
          <label className="field sm:col-span-3"><span>{t('Notes (printed on the bill)')}</span>
            <input value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={t('e.g. Transport: VRL, LR no. 1234')} /></label>
          {mode === 'purchase' && (
            <div className="sm:col-span-3">
              <PhotoPicker photos={photos} onChange={setPhotos} label={t('Add photo of the supplier bill')} />
            </div>
          )}
        </div>
      </section>

      {/* 4. Totals */}
      <section className="card num space-y-1.5 bg-muted/40">
        {totalsError ? <p className="text-pay">{totalsError}</p> : totals && (
          <>
            <Row label={t('Taxable value')} value={totals.taxablePaise} />
            {noGst ? null : interState ? <Row label="IGST" value={totals.igst} /> : <><Row label="CGST" value={totals.cgst} /><Row label="SGST" value={totals.sgst} /></>}
            <Row label={t('Round off')} value={totals.roundOffPaise} />
            <div className="flex justify-between border-t border-border pt-2 text-xl font-semibold"><span>{t('Total')}</span><span>{formatINR(totals.totalPaise)}</span></div>
          </>
        )}
      </section>

      {/* Sticky save bar */}
      {/* Phones: the bottom menu is hidden on this page (Nav.tsx), so the bar sits at the very bottom. */}
      <div className={`sticky bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 flex items-center gap-3 rounded-2xl border-2 ${SHOP_BAR[f.shop_id] ?? SHOP_BAR[1]} bg-card/95 px-3 py-2.5 shadow-lg shadow-black/30 backdrop-blur md:bottom-4`}>
        <span className={`chip shrink-0 px-3 py-1.5 text-sm font-bold ${SHOP_TONE[f.shop_id] ?? SHOP_TONE[1]}`}>{business ? shopLabel(business) : ''}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted-foreground">{missing || t('Total')}</div>
          <div className="num text-xl leading-tight font-semibold" aria-hidden>{totals ? formatINR(totals.totalPaise) : '—'}</div>
        </div>
        <button className={`btn ${mode === 'invoice' ? 'btn-gold rounded-full px-6' : 'btn-primary'} text-lg`} disabled={save.state === 'saving' || uploading || !!missing}>
          {uploading ? t('Saving photo…') : save.state === 'saving' ? t('Saving…') : doc ? t('Save changes') : (mode === 'invoice' ? t('Save invoice') : t('Save purchase'))}
        </button>
      </div>
      {save.state !== 'idle' && save.state !== 'saving' && <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />}
    </form>
        {showPaper && business && (
          <div className={`${view === 'split' ? 'hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-auto lg:rounded-2xl' : ''}`}>
            <PaperFrame zoom={zoom}><InvoicePaper doc={previewDoc} business={business} logoUrl={images[business?.id ?? 1]?.logo} signatureUrl={images[business?.id ?? 1]?.signature} draft /></PaperFrame>
            {view === 'preview' && (
              <div className="mt-3 flex justify-end">
                <button type="button" className="btn btn-gold rounded-full px-6 text-base font-semibold" disabled={save.state === 'saving' || !!missing} onClick={submit}>
                  {save.state === 'saving' ? t('Saving…') : doc ? t('Save changes') : t('Save invoice')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span>{formatINR(value)}</span></div>;
}
