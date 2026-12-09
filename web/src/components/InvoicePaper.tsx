/* eslint-disable @next/next/no-img-element -- signed storage URLs and data-URI QR codes, not optimisable */
import { taxByRate } from '@/lib/document';
import { formatAmount as amt, formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';
import { amountInWords } from '@/lib/words';
import { formatTime } from '@/lib/month';

const pdfDate = (iso: string) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

/**
 * The invoice as it prints: an A4 sheet, always white, in the same layout and colours as the PDF.
 * Used for the live preview while billing and on the invoice page.
 */
export function InvoicePaper({ doc, business: b, logoUrl, signatureUrl, upiQr, draft }: {
  doc: DocRow; business: Business; logoUrl?: string; signatureUrl?: string; upiQr?: string; draft?: boolean;
}) {
  const n = (v: number) => Number(v);
  const cancelled = doc.status === 'cancelled';
  const rows = taxByRate(doc, doc.lines);
  // H&D (no GSTIN): no HSN column. Fixed columns: #, description, (HSN), qty.
  const fixed = b.gst_registered !== false ? 4 : 3;
  const cols = fixed + (doc.show_amounts !== false ? (b.gst_registered !== false ? 5 : 3) : 0);
  const units = new Set(doc.lines.map((l) => l.unit));
  const totalQty = doc.lines.reduce((t, l) => t + n(l.qty), 0);
  const place = [b.city, b.pincode && `- ${b.pincode}`].filter(Boolean).join(' ');
  const gst = b.gst_registered !== false;
  const money = doc.show_amounts !== false;
  const bank = doc.show_bank !== false;
  const title = `${gst ? 'TAX INVOICE' : 'INVOICE'}${cancelled ? ' (CANCELLED)' : ''}`;

  return (
    <div className="relative mx-auto w-[794px] min-h-[1123px] bg-white px-[42px] pt-[40px] pb-[60px] text-[11.5px] leading-[1.45] text-[#1f1b16] shadow-[0_30px_70px_-30px_rgba(0,0,0,.6)]"
      style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      {cancelled && <div className="pointer-events-none absolute top-[420px] left-[90px] -rotate-[30deg] text-[92px] font-bold text-[#a8322a] opacity-15">CANCELLED</div>}

      {/* Letterhead */}
      <div className="flex items-start gap-4">
        {logoUrl && <img src={logoUrl} alt="" className="h-[76px] w-auto max-w-[150px] shrink-0 object-contain object-left" />}
        <div className="min-w-0 flex-1">
          <div className="text-[25px] leading-tight font-bold">{b.name}</div>
          {b.tagline && <div className="mt-0.5 text-[12.5px] text-[#b8862b] italic">{b.tagline}</div>}
          {gst && <div className="mt-1.5 text-[#6b645a]">{b.address}</div>}
          {gst && <div className="text-[#6b645a]">{[place, `${stateName(b.state_code)} (${b.state_code})`].filter(Boolean).join(', ')}</div>}
        </div>
        <div className="w-[270px]">
          <div className="text-right text-[19px] font-bold tracking-[0.12em]">{title}</div>
          <div className="mt-0.5 text-right text-[10px] text-[#6b645a]">Original for recipient</div>
          <div className="mt-2 border-l-[3px] border-[#b8862b] pl-3">
            {b.gstin && <Field label="GSTIN" value={b.gstin} strong />}
            {b.pan && <Field label="PAN" value={b.pan} />}
            {/* H&D (no GST): no contact name, phone or email on paper, like the PDF. */}
            {gst && b.contact_person && <Field label="Contact" value={b.contact_person} />}
            {gst && b.phone && <Field label="Phone" value={b.phone} />}
            {gst && b.email && <Field label="Email" value={b.email} />}
          </div>
        </div>
      </div>
      <div className="mt-3 h-[3.5px] bg-[#b8862b]" />
      <div className="mt-[2px] h-[1.3px] bg-[#a8322a]" />

      {/* Bill to + details */}
      <div className="mt-4 mb-4 flex gap-5">
        <div className="min-w-0 flex-1">
          <div className="text-[9.5px] tracking-wide text-[#6b645a]">BILL TO</div>
          {doc.party ? (
            <>
              <div className="text-[15px] font-bold">{doc.party.name}</div>
              {doc.party.address && <div>{doc.party.address}</div>}
              <div>{stateName(doc.party.state_code)} ({doc.party.state_code})</div>
              {gst && <div className="font-semibold">{doc.party.gstin ? `GSTIN ${doc.party.gstin}` : 'Unregistered (no GSTIN)'}</div>}
              {doc.party.phone && <div className="text-[#6b645a]">Phone {doc.party.phone}</div>}
            </>
          ) : <div className="text-[#9a9387] italic">Choose a customer</div>}
        </div>
        <div className="w-[270px] border-l-[3px] border-[#b8862b] pl-3">
          <Field label="Invoice no." value={doc.doc_no || (draft ? 'Given on save' : '')} strong />
          <Field label="Date" value={pdfDate(doc.date)} />
          {doc.due_date && <Field label="Payment due" value={pdfDate(doc.due_date)} red strong />}
          {doc.created_at && <Field label="Time" value={formatTime(doc.created_at)} />}
          <Field label="Place of supply" value={doc.place_of_supply ? `${stateName(doc.place_of_supply)} (${doc.place_of_supply})` : '—'} />
          {gst && money && <Field label="Tax" value={doc.inter_state ? 'IGST' : 'CGST + SGST'} />}
        </div>
      </div>

      {/* Lines */}
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y-[1.2px] border-[#1f1b16] bg-[#f7efdf] text-left font-semibold">
            <th className="w-[4%] px-1 py-1.5">#</th><th className="px-1">Description of goods</th>{gst && <th className="w-[9%] px-1">HSN</th>}
            <th className="w-[9%] px-1 text-right">Qty</th>
            {money && <><th className="w-[11%] px-1 text-right">Rate</th><th className="w-[6%] px-1 text-right">Disc%</th></>}
            {money && gst && <><th className="w-[13%] px-1 text-right">Taxable value</th><th className="w-[6%] px-1 text-right">GST</th></>}
            {money && <th className="w-[13%] px-1 text-right">Amount</th>}
          </tr>
        </thead>
        <tbody>
          {doc.lines.length === 0 && (
            <tr><td colSpan={cols} className="py-6 text-center text-[#9a9387] italic">Add items to see them here</td></tr>
          )}
          {doc.lines.map((l, i) => (
            <tr key={i} className="border-b border-[#d9d2c5] text-[12.5px] font-semibold">
              <td className="px-1 py-1.5">{i + 1}</td>
              <td className="px-1 font-semibold">{l.description}</td>
              {gst && <td className="px-1">{l.hsn ?? ''}</td>}
              <td className="px-1 text-right">{n(l.qty)} {l.unit}</td>
              {money && <><td className="px-1 text-right">{amt(n(l.rate_paise))}</td>
              <td className="px-1 text-right">{n(l.discount_pct) ? n(l.discount_pct) : ''}</td></>}
              {money && gst && <><td className="px-1 text-right">{amt(n(l.taxable_paise))}</td>
              <td className="px-1 text-right">{l.gst_rate}%</td></>}
              {money && <td className="px-1 text-right font-semibold">{amt(n(l.taxable_paise) + n(l.cgst_paise) + n(l.sgst_paise) + n(l.igst_paise))}</td>}
            </tr>
          ))}
          <tr className="border-b-[1.2px] border-[#1f1b16] font-semibold">
            <td /><td className="px-1 py-1.5">{doc.lines.length} {doc.lines.length === 1 ? 'item' : 'items'}</td>{gst && <td />}
            <td className="px-1 text-right">{units.size === 1 ? `${totalQty} ${[...units][0]}` : ''}</td>{cols > fixed && <td colSpan={cols - fixed} />}
          </tr>
        </tbody>
      </table>

      {doc.parcels && doc.parcels.length > 0 && (
        <div className="mt-3">
          <div className="text-[9.5px] tracking-wide text-[#6b645a]">PACKING: {doc.parcels.length} {doc.parcels.length === 1 ? 'PARCEL' : 'PARCELS'}</div>
          <table className="w-full">
            <tbody>
              {doc.parcels.map((p, i) => (
                <tr key={i} className="border-b border-[#d9d2c5] align-top">
                  <td className="w-[14%] py-0.5 font-semibold">Parcel {i + 1}</td>
                  <td>{p.map((e) => { const l = doc.lines[e.line - 1]; return l ? `${l.description} × ${e.qty} ${l.unit}` : ''; }).filter(Boolean).join(',  ')}</td>
                  <td className="w-[14%] text-right">{p.reduce((s, e) => s + e.qty, 0)} pcs</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Words + tax summary | totals */}
      {money && <div className="mt-3 flex gap-5">
        <div className="min-w-0 flex-1">
          <div className="text-[9.5px] tracking-wide text-[#6b645a]">AMOUNT IN WORDS</div>
          <div className="mb-3 font-semibold">{amountInWords(n(doc.total_paise))}</div>
          {gst && <>
          <div className="text-[9.5px] tracking-wide text-[#6b645a]">TAX SUMMARY</div>
          <table className="w-full">
            <thead><tr className="border-b border-[#1f1b16] font-semibold">
              <td>Rate</td><td className="text-right">Taxable</td>
              {doc.inter_state ? <td className="text-right">IGST</td> : <><td className="text-right">CGST</td><td className="text-right">SGST</td></>}
              <td className="text-right">Total tax</td>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.rate} className="border-b border-[#d9d2c5]">
                  <td className="py-0.5">{r.rate}%</td><td className="text-right">{amt(r.taxable)}</td>
                  {doc.inter_state ? <td className="text-right">{amt(r.igst)}</td> : <><td className="text-right">{amt(r.cgst)}</td><td className="text-right">{amt(r.sgst)}</td></>}
                  <td className="text-right">{amt(r.cgst + r.sgst + r.igst)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </>}
        </div>
        <div className="w-[270px]">
          {n(doc.freight_paise) > 0 && <Field label="Freight" value={amt(n(doc.freight_paise))} />}
          {n(doc.packing_paise) > 0 && <Field label="Packing" value={amt(n(doc.packing_paise))} />}
          {n(doc.bill_discount_paise) > 0 && <Field label="Discount" value={`-${amt(n(doc.bill_discount_paise))}`} />}
          <Field label={gst ? 'Taxable value' : 'Sub total'} value={amt(n(doc.taxable_paise))} />
          {!gst ? null : doc.inter_state ? <Field label="IGST" value={amt(n(doc.igst_paise))} />
            : <><Field label="CGST" value={amt(n(doc.cgst_paise))} /><Field label="SGST" value={amt(n(doc.sgst_paise))} /></>}
          {n(doc.round_off_paise) !== 0 && <Field label="Round off" value={amt(n(doc.round_off_paise))} />}
          <div className="mt-1.5 flex items-center justify-between bg-[#1f1b16] px-3 py-2 text-white">
            <span className="text-[14px] font-bold">Total</span><span className="text-[17px] font-bold">{formatINR(n(doc.total_paise))}</span>
          </div>
        </div>
      </div>}

      {doc.notes && <div className="mt-3"><div className="text-[9.5px] tracking-wide text-[#6b645a]">NOTE</div><div>{doc.notes}</div></div>}

      {/* Bank, UPI, terms | signature */}
      <div className="mt-5 flex gap-5 border-t border-[#d9d2c5] pt-3">
        <div className="min-w-0 flex-1 space-y-2">
          {b.bank_name && bank && (
            <div>
              <div className="text-[9.5px] tracking-wide text-[#6b645a]">BANK DETAILS</div>
              <div className="font-semibold">{b.account_name ?? b.name}</div>
              <div>{b.bank_name}</div>
              {b.account_number && <div>A/c no. {b.account_number}</div>}
              {b.ifsc && <div>IFSC {b.ifsc}</div>}
            </div>
          )}
          {b.terms && (
            <div>
              <div className="text-[9.5px] tracking-wide text-[#6b645a]">TERMS AND CONDITIONS</div>
              <div className="text-[10.5px] whitespace-pre-line text-[#6b645a]">{b.terms}</div>
            </div>
          )}
        </div>
        {upiQr && money && bank && (
          <div className="w-[120px] text-center">
            <img src={upiQr} alt="UPI payment QR code" className="mx-auto size-[104px]" />
            <div className="text-[9.5px] text-[#6b645a]">Scan to pay {formatINR(n(doc.total_paise))} by UPI</div>
          </div>
        )}
        <div className="flex w-[210px] shrink-0 flex-col items-center text-center">
          <div className="font-semibold">For {b.name}</div>
          {/* The signature sits just above the line, as if signed on it. */}
          <div className="mt-2 flex h-[64px] w-full items-end justify-center">
            {signatureUrl && <img src={signatureUrl} alt="Signature" className="max-h-[64px] max-w-[170px] object-contain" />}
          </div>
          <div className="mt-1 w-full border-t border-[#1f1b16] pt-1 text-[10.5px] text-[#6b645a]">Authorised signatory</div>
        </div>
      </div>

      <div className="absolute inset-x-[42px] bottom-[22px] flex justify-between text-[9.5px] text-[#6b645a]">
        <span>{doc.doc_no ? `${doc.doc_no}    ` : ''}This is a computer-generated invoice. E. &amp; O.E.</span>
      </div>
    </div>
  );
}

function Field({ label, value, strong, red }: { label: string; value: string; strong?: boolean; red?: boolean }) {
  return (
    <div className={`flex justify-between py-[2px] ${red ? 'text-[#a8322a]' : ''}`}>
      <span className={red ? 'font-semibold' : 'text-[#6b645a]'}>{label}</span>
      <span className={strong ? 'font-bold' : 'font-semibold'}>{value}</span>
    </div>
  );
}

/** Shows the 794px-wide sheet at a zoom factor (CSS zoom keeps layout height right for long invoices). */
export function PaperFrame({ zoom, children }: { zoom: number; children: React.ReactNode }) {
  return (
    <div className="overflow-auto rounded-2xl border bg-[#2a2825]/40 p-4 dark:bg-black/40">
      <div style={{ zoom }} className="mx-auto w-[794px]">{children}</div>
    </div>
  );
}
