'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { SaveStatus } from '@/components/SaveStatus';
import { todayIST } from '@/lib/fy';
import { calcDocument, formatINR, GST_RATES, type GstRate, rupeesToPaise } from '@/lib/gst';
import type { DocRow, ItemWithStock } from '@/lib/queries';
import type { SaveResult } from '@/lib/save';
import { GST_STATES } from '@/lib/states';
import type { Party } from '@/lib/types';
import { useSave } from '@/lib/useSave';

type Line = {
  key: string; item_id: string; description: string; hsn: string; qty: string; unit: string;
  rate: string; discount_pct: string; gst_rate: string; itc_eligible: boolean;
};
type Form = {
  id: string; date: string; party_id: string; place_of_supply: string; supplier_bill_no: string;
  freight: string; packing: string; bill_discount: string; notes: string; lines: Line[];
};

const DRAFT_KEY = 'draft:invoice';
const rs = (p: number) => (p ? (p / 100).toFixed(2) : '');
const paise = (s: string) => { const p = rupeesToPaise(s || '0'); return Number.isFinite(p) ? p : 0; };
const num = (s: string) => { const n = Number(s); return Number.isFinite(n) ? n : 0; };
const newKey = () => crypto.randomUUID();

function fromDoc(doc: DocRow): Form {
  return {
    id: doc.id, date: doc.date, party_id: doc.party_id, place_of_supply: doc.place_of_supply ?? doc.party.state_code,
    supplier_bill_no: doc.supplier_bill_no ?? '', freight: rs(doc.freight_paise), packing: rs(doc.packing_paise),
    bill_discount: rs(doc.bill_discount_paise), notes: doc.notes ?? '',
    lines: doc.lines.map((l) => ({
      key: newKey(), item_id: l.item_id, description: l.description, hsn: l.hsn ?? '', qty: String(l.qty), unit: l.unit,
      rate: rs(l.rate_paise), discount_pct: String(l.discount_pct), gst_rate: String(l.gst_rate), itc_eligible: l.itc_eligible ?? true,
    })),
  };
}

const emptyForm = (party?: Party): Form => ({
  id: crypto.randomUUID(), date: todayIST(), party_id: party?.id ?? '', place_of_supply: party?.state_code ?? '',
  supplier_bill_no: '', freight: '', packing: '', bill_discount: '', notes: '', lines: [],
});

function readDraft(): Form | null {
  try { const s = localStorage.getItem(DRAFT_KEY); return s ? (JSON.parse(s) as Form) : null; } catch { return null; }
}
function writeDraft(f: Form | null) {
  try { if (f) localStorage.setItem(DRAFT_KEY, JSON.stringify(f)); else localStorage.removeItem(DRAFT_KEY); } catch { /* storage blocked: draft is a convenience only */ }
}

export function DocumentForm({ mode, parties, items, businessState, doc, defaultPartyId, save: action }: {
  mode: 'invoice' | 'purchase';
  parties: Party[];
  items: ItemWithStock[];
  businessState: string;
  doc?: DocRow;
  defaultPartyId?: string;
  save: (raw: unknown) => Promise<SaveResult<{ id: string }>>;
}) {
  const router = useRouter();
  const save = useSave(action);
  const useDraft = mode === 'invoice' && !doc;
  const [f, setF] = useState<Form>(() => (doc ? fromDoc(doc) : emptyForm(parties.find((p) => p.id === defaultPartyId))));
  const [draft, setDraft] = useState<Form | null>(null);

  // localStorage only exists after hydration, so the draft is read in an effect.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (useDraft) setDraft(readDraft()); }, [useDraft]);
  useEffect(() => { if (useDraft && f.lines.length) writeDraft(f); }, [useDraft, f]);

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  // On edit, this document's own quantities are already taken out of stock.
  const ownQty = useMemo(() => {
    const m = new Map<string, number>();
    if (mode === 'invoice') doc?.lines.forEach((l) => m.set(l.item_id, (m.get(l.item_id) ?? 0) + Number(l.qty)));
    return m;
  }, [doc, mode]);

  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const setLine = (key: string, patch: Partial<Line>) => setF((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const addItem = (itemId: string) => {
    const it = itemById.get(itemId);
    if (!it) return;
    const rate = mode === 'invoice' ? it.sale_rate_paise : it.purchase_rate_paise;
    setF((x) => ({ ...x, lines: [...x.lines, {
      key: newKey(), item_id: it.id, description: it.name, hsn: it.hsn ?? '', qty: '1', unit: it.unit,
      rate: rs(Number(rate)), discount_pct: '0', gst_rate: String(it.gst_rate), itc_eligible: true,
    }] }));
  };

  const interState = !!f.place_of_supply && f.place_of_supply !== businessState;
  let totals: ReturnType<typeof calcDocument> | null = null;
  let totalsError = '';
  try {
    totals = calcDocument({
      lines: f.lines.map((l) => ({ qty: num(l.qty), ratePaise: paise(l.rate), discountPct: num(l.discount_pct), gstRate: num(l.gst_rate) as GstRate })),
      freightPaise: paise(f.freight), packingPaise: paise(f.packing), billDiscountPaise: paise(f.bill_discount), interState,
    });
  } catch (e) { totalsError = (e as Error).message; }

  const submit = async () => {
    const r = await save.run({
      ...f,
      lines: f.lines.map((l) => ({ ...l, itc_eligible: mode === 'purchase' ? l.itc_eligible : undefined })),
    });
    if (!r.ok) return;
    if (useDraft) writeDraft(null);
    router.push(`/${mode === 'invoice' ? 'invoices' : 'purchases'}/${r.data.id}`);
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {draft && (
        <div className="card flex flex-wrap items-center gap-3 border-amber-400 bg-amber-50">
          <span>You have an unsaved invoice from before.</span>
          <button type="button" className="btn" onClick={() => { setF(draft); setDraft(null); }}>Restore it</button>
          <button type="button" className="btn" onClick={() => { writeDraft(null); setDraft(null); }}>Discard</button>
        </div>
      )}

      <div className="card grid gap-4 sm:grid-cols-3">
        <label className="field sm:col-span-2">
          <span>{mode === 'invoice' ? 'Customer' : 'Supplier'}</span>
          <select required value={f.party_id} onChange={(e) => {
            const p = parties.find((x) => x.id === e.target.value);
            set({ party_id: e.target.value, place_of_supply: p?.state_code ?? f.place_of_supply });
          }}>
            <option value="" disabled>Choose…</option>
            {parties.map((p) => <option key={p.id} value={p.id}>{p.name}{p.gstin ? '' : ' (no GSTIN)'}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label className="field">
          <span>{mode === 'invoice' ? 'Place of supply' : 'Supplier state'}</span>
          <select required value={f.place_of_supply} onChange={(e) => set({ place_of_supply: e.target.value })}>
            <option value="" disabled>Choose state</option>
            {GST_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} – {s.name}</option>)}
          </select>
        </label>
        {mode === 'purchase' && (
          <label className="field">
            <span>Supplier bill no.</span>
            <input value={f.supplier_bill_no} onChange={(e) => set({ supplier_bill_no: e.target.value })} />
          </label>
        )}
        <p className="self-end pb-2 text-slate-600">{f.place_of_supply ? (interState ? 'IGST (other state)' : 'CGST + SGST (same state)') : ''}</p>
      </div>

      <div className="space-y-3">
        {f.lines.map((l, idx) => {
          const it = itemById.get(l.item_id);
          const available = it ? it.stock + (ownQty.get(l.item_id) ?? 0) : 0;
          const short = mode === 'invoice' && it && num(l.qty) > available;
          return (
            <div key={l.key} className="card grid grid-cols-2 gap-3 sm:grid-cols-6">
              <label className="field col-span-2 sm:col-span-3">
                <span>Item {idx + 1}</span>
                <input value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} required />
              </label>
              <label className="field"><span>Qty ({l.unit})</span>
                <input inputMode="decimal" value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} required /></label>
              <label className="field"><span>Rate ₹</span>
                <input inputMode="decimal" value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value })} required /></label>
              <label className="field"><span>GST %</span>
                <select value={l.gst_rate} onChange={(e) => setLine(l.key, { gst_rate: e.target.value })}>
                  {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                </select></label>
              <label className="field"><span>HSN</span>
                <input value={l.hsn} onChange={(e) => setLine(l.key, { hsn: e.target.value })} /></label>
              <label className="field"><span>Disc %</span>
                <input inputMode="decimal" value={l.discount_pct} onChange={(e) => setLine(l.key, { discount_pct: e.target.value })} /></label>
              {mode === 'purchase' && (
                <label className="flex items-center gap-2 self-end pb-3">
                  <input type="checkbox" className="h-5 w-5" checked={l.itc_eligible} onChange={(e) => setLine(l.key, { itc_eligible: e.target.checked })} />
                  <span>GST credit (ITC)</span>
                </label>
              )}
              <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 sm:col-span-6">
                <span className="font-semibold">{totals ? formatINR(totals.lines[idx].taxablePaise) : ''} + GST</span>
                {short && <span className="rounded bg-amber-100 px-2 py-1 text-amber-900">Only {available} in stock — you can still save</span>}
                <button type="button" className="btn" onClick={() => setF((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}>Remove</button>
              </div>
            </div>
          );
        })}
        <label className="field card">
          <span>Add item</span>
          <select value="" onChange={(e) => addItem(e.target.value)}>
            <option value="">+ Choose an item to add…</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.stock} {i.unit} in stock)</option>)}
          </select>
        </label>
      </div>

      <div className="card grid gap-4 sm:grid-cols-3">
        <label className="field"><span>Freight / transport ₹</span>
          <input inputMode="decimal" value={f.freight} onChange={(e) => set({ freight: e.target.value })} /></label>
        <label className="field"><span>Packing ₹</span>
          <input inputMode="decimal" value={f.packing} onChange={(e) => set({ packing: e.target.value })} /></label>
        <label className="field"><span>Discount on whole bill ₹</span>
          <input inputMode="decimal" value={f.bill_discount} onChange={(e) => set({ bill_discount: e.target.value })} /></label>
        <label className="field sm:col-span-3"><span>Notes</span>
          <input value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      </div>

      <div className="card space-y-1 text-lg">
        {totalsError ? <p className="text-red-700">{totalsError}</p> : totals && (
          <>
            <Row label="Taxable value" value={totals.taxablePaise} />
            {interState ? <Row label="IGST" value={totals.igst} /> : <><Row label="CGST" value={totals.cgst} /><Row label="SGST" value={totals.sgst} /></>}
            <Row label="Round off" value={totals.roundOffPaise} />
            <Row label="Total" value={totals.totalPaise} bold />
          </>
        )}
      </div>

      <div className="sticky bottom-16 z-10 flex flex-wrap items-center gap-3 rounded-xl bg-white/95 p-3 shadow lg:bottom-2">
        <button className="btn btn-primary text-lg" disabled={save.state === 'saving' || f.lines.length === 0}>
          {save.state === 'saving' ? 'Saving…' : doc ? 'Save changes' : `Save ${mode}`}
        </button>
        <SaveStatus state={save.state} error={save.error} onRetry={save.retry} />
      </div>
    </form>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return <div className={`flex justify-between ${bold ? 'border-t pt-2 text-xl font-bold' : ''}`}><span>{label}</span><span>{formatINR(value)}</span></div>;
}
