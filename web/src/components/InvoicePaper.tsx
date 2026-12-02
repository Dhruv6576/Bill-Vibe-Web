/* eslint-disable @next/next/no-img-element -- signed storage URLs and data-URI QR codes, not optimisable */
import { taxByRate } from '@/lib/document';
import { formatAmount as amt, formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';
import { amountInWords } from '@/lib/words';

const pdfDate = (iso: string) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

/** Column layout shared by the header, lines, filler and total rows. */
const COLS = [
  { label: '#', w: '4%' }, { label: 'Description of goods', w: '30%' }, { label: 'HSN/SAC', w: '10%' },
  { label: 'Qty', w: '9%', r: true }, { label: 'Rate', w: '10%', r: true }, { label: 'Disc%', w: '6%', r: true },
  { label: 'Taxable value', w: '12%', r: true }, { label: 'GST', w: '6%', r: true }, { label: 'Amount', w: '13%', r: true },
];
const MIN_ROWS = 14;

/**
 * The invoice as it prints: an A4 sheet, always white, boxed like a standard Indian GST invoice.
 * Same layout as the PDF (src/pdf/InvoicePdf.tsx). Used for the live preview and on the invoice page.
 */
export function InvoicePaper({ doc, business: b, logoUrl, signatureUrl, upiQr, draft }: {
  doc: DocRow; business: Business; logoUrl?: string; signatureUrl?: string; upiQr?: string; draft?: boolean;
}) {
  const n = (v: number) => Number(v);
  const cancelled = doc.status === 'cancelled';
  const rows = taxByRate(doc, doc.lines);
  const units = new Set(doc.lines.map((l) => l.unit));
  const totalQty = doc.lines.reduce((t, l) => t + n(l.qty), 0);
  const lineAmt = (l: DocRow['lines'][number]) => n(l.taxable_paise) + n(l.cgst_paise) + n(l.sgst_paise) + n(l.igst_paise);
  const place = [b.city, b.pincode && `- ${b.pincode}`].filter(Boolean).join(' ');
  const totalTax = n(doc.cgst_paise) + n(doc.sgst_paise) + n(doc.igst_paise);
  const charges = n(doc.freight_paise) + n(doc.packing_paise);

  return (
    <div className="relative mx-auto w-[794px] min-h-[1123px] bg-white px-[34px] pt-[30px] pb-[48px] text-[11px] leading-[1.4] text-[#1f1b16] shadow-[0_30px_70px_-30px_rgba(0,0,0,.6)]"
      style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      {cancelled && <div className="pointer-events-none absolute top-[430px] left-[110px] -rotate-[30deg] text-[92px] font-bold text-[#a8322a] opacity-15">CANCELLED</div>}

      <div className="border border-[#1f1b16]">
        {/* Title strip */}
        <div className="flex items-center justify-between bg-[#1f1b16] px-3 py-1.5 text-white">
          <span className="text-[13px] font-bold tracking-[0.2em]">{cancelled ? 'TAX INVOICE (CANCELLED)' : 'TAX INVOICE'}</span>
          <span className="text-[9.5px] tracking-[0.08em] text-[#e8d3a5]">ORIGINAL FOR RECIPIENT</span>
        </div>

        {/* Seller */}
        <div className="flex items-start gap-4 px-3 py-3">
          {logoUrl && <img src={logoUrl} alt="" className="size-[70px] object-contain" />}
          <div className="min-w-0 flex-1">
            <div className="text-[23px] leading-tight font-bold tracking-tight">{b.name}</div>
            {b.tagline && <div className="text-[12px] font-medium text-[#b8862b] italic">{b.tagline}</div>}
            <div className="mt-1 text-[#4a443c]">{[b.address, place].filter(Boolean).join(', ')}</div>
            <div className="text-[#4a443c]">{[b.phone && `Phone ${b.phone}`, b.email].filter(Boolean).join('   |   ')}</div>
          </div>
          <div className="w-[230px] space-y-0.5 border-l border-[#d9d2c5] pl-3">
            {b.gstin && <KV k="GSTIN" v={b.gstin} bold />}
            {b.pan && <KV k="PAN" v={b.pan} />}
            <KV k="State" v={`${stateName(b.state_code)} (${b.state_code})`} />
            {b.contact_person && <KV k="Contact" v={b.contact_person} />}
          </div>
        </div>

        {/* Buyer | invoice details */}
        <div className="flex border-t border-[#1f1b16]">
          <div className="min-w-0 flex-1 px-3 py-2">
            <Label>Bill to</Label>
            {doc.party ? (
              <>
                <div className="text-[14px] font-bold">{doc.party.name}</div>
                {doc.party.address && <div className="text-[#4a443c]">{doc.party.address}</div>}
                <div className="mt-1 flex flex-wrap gap-x-5">
                  <span><span className="text-[#6b645a]">GSTIN </span><b>{doc.party.gstin ?? 'Unregistered'}</b></span>
                  <span><span className="text-[#6b645a]">State </span>{stateName(doc.party.state_code)} ({doc.party.state_code})</span>
                  {doc.party.phone && <span><span className="text-[#6b645a]">Phone </span>{doc.party.phone}</span>}
                </div>
              </>
            ) : <div className="py-2 text-[#9a9387] italic">Choose a customer</div>}
          </div>
          <div className="grid w-[300px] shrink-0 grid-cols-2 border-l border-[#1f1b16]">
            <Cell k="Invoice no." v={doc.doc_no || (draft ? 'Given on save' : '')} strong />
            <Cell k="Invoice date" v={pdfDate(doc.date)} strong left />
            <Cell k="Place of supply" v={doc.place_of_supply ? `${stateName(doc.place_of_supply)} (${doc.place_of_supply})` : '—'} top />
            <Cell k="Tax type" v={doc.inter_state ? 'IGST (inter-state)' : 'CGST + SGST'} top left />
          </div>
        </div>

        {/* Lines */}
        <table className="w-full table-fixed border-collapse border-t border-[#1f1b16]">
          <colgroup>{COLS.map((c) => <col key={c.label} style={{ width: c.w }} />)}</colgroup>
          <thead>
            <tr className="bg-[#f7efdf] text-[10.5px] font-semibold">
              {COLS.map((c, i) => (
                <th key={c.label} className={`whitespace-nowrap border-b border-[#1f1b16] px-1.5 py-1.5 ${i ? 'border-l border-l-[#c9bfae]' : ''} ${c.r ? 'text-right' : 'text-left'}`}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={i} className="align-top">
                <Td i={0}>{i + 1}</Td>
                <Td i={1} className="font-semibold">{l.description}</Td>
                <Td i={2}>{l.hsn ?? ''}</Td>
                <Td i={3} r>{n(l.qty)} {l.unit}</Td>
                <Td i={4} r>{amt(n(l.rate_paise))}</Td>
                <Td i={5} r>{n(l.discount_pct) ? n(l.discount_pct) : ''}</Td>
                <Td i={6} r>{amt(n(l.taxable_paise))}</Td>
                <Td i={7} r>{l.gst_rate}%</Td>
                <Td i={8} r className="font-semibold">{amt(lineAmt(l))}</Td>
              </tr>
            ))}
            {charges > 0 && (
              <tr className="align-top text-[#4a443c]">
                <Td i={0} /><Td i={1}>{[n(doc.freight_paise) > 0 && 'Freight', n(doc.packing_paise) > 0 && 'Packing'].filter(Boolean).join(' and ')}</Td>
                <Td i={2} /><Td i={3} /><Td i={4} /><Td i={5} /><Td i={6} r>{amt(charges)}</Td><Td i={7} /><Td i={8} />
              </tr>
            )}
            {/* Empty ruled space so a short invoice still fills the box */}
            <tr style={{ height: Math.max(0, MIN_ROWS - doc.lines.length) * 24 }}>
              {COLS.map((c, i) => <Td key={c.label} i={i}>{i === 1 && doc.lines.length === 0 ? <span className="text-[#9a9387] italic">Add items to see them here</span> : null}</Td>)}
            </tr>
            <tr className="bg-[#faf6ee] font-semibold">
              <td className="border-y border-[#1f1b16]" />
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae] px-1.5 py-1.5">Total ({doc.lines.length} {doc.lines.length === 1 ? 'item' : 'items'})</td>
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae]" />
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae] px-1.5 text-right">{units.size === 1 ? `${totalQty} ${[...units][0]}` : totalQty || ''}</td>
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae]" />
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae]" />
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae] px-1.5 text-right">{amt(n(doc.taxable_paise))}</td>
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae]" />
              <td className="border-y border-l border-[#1f1b16] border-l-[#c9bfae] px-1.5 text-right">{amt(n(doc.taxable_paise) + totalTax)}</td>
            </tr>
          </tbody>
        </table>

        {/* Words, bank, UPI | totals */}
        <div className="flex">
          <div className="min-w-0 flex-1 space-y-2.5 px-3 py-2">
            <div>
              <Label>Amount in words</Label>
              <div className="font-semibold">{amountInWords(n(doc.total_paise))}</div>
            </div>
            {(b.bank_name || upiQr) && (
              <div className="flex gap-4">
                {b.bank_name && (
                  <div className="min-w-0 flex-1">
                    <Label>Bank details</Label>
                    <div className="grid grid-cols-[78px_1fr] gap-x-2">
                      <span className="text-[#6b645a]">Account name</span><b>{b.account_name ?? b.name}</b>
                      <span className="text-[#6b645a]">Bank</span><span>{b.bank_name}</span>
                      {b.account_number && <><span className="text-[#6b645a]">A/c no.</span><b>{b.account_number}</b></>}
                      {b.ifsc && <><span className="text-[#6b645a]">IFSC</span><span>{b.ifsc}</span></>}
                    </div>
                  </div>
                )}
                {upiQr && (
                  <div className="w-[104px] text-center">
                    <img src={upiQr} alt="UPI payment QR code" className="mx-auto size-[88px]" />
                    <div className="text-[9px] leading-tight text-[#6b645a]">Scan to pay by UPI</div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="w-[300px] shrink-0 border-l border-[#1f1b16]">
            <div className="space-y-0.5 px-3 py-2">
              {n(doc.bill_discount_paise) > 0 && <KV k="Discount" v={`-${amt(n(doc.bill_discount_paise))}`} />}
              <KV k="Taxable value" v={amt(n(doc.taxable_paise))} />
              {doc.inter_state ? <KV k="IGST" v={amt(n(doc.igst_paise))} />
                : <><KV k="CGST" v={amt(n(doc.cgst_paise))} /><KV k="SGST" v={amt(n(doc.sgst_paise))} /></>}
              {n(doc.round_off_paise) !== 0 && <KV k="Round off" v={amt(n(doc.round_off_paise))} />}
            </div>
            <div className="flex items-center justify-between border-t border-[#1f1b16] bg-[#1f1b16] px-3 py-2 text-white">
              <span className="text-[12px] font-bold tracking-[0.12em]">GRAND TOTAL</span>
              <span className="text-[17px] font-bold">{formatINR(n(doc.total_paise))}</span>
            </div>
          </div>
        </div>

        {/* Tax summary */}
        <table className="w-full border-collapse border-t border-[#1f1b16] text-[10.5px]">
          <thead>
            <tr className="bg-[#f7efdf] font-semibold">
              <th className="px-3 py-1 text-left">GST rate</th>
              <th className="border-l border-[#c9bfae] px-2 text-right">Taxable value</th>
              {doc.inter_state ? <th className="border-l border-[#c9bfae] px-2 text-right">IGST</th>
                : <><th className="border-l border-[#c9bfae] px-2 text-right">CGST</th><th className="border-l border-[#c9bfae] px-2 text-right">SGST</th></>}
              <th className="border-l border-[#c9bfae] px-3 text-right">Total tax</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rate} className="border-t border-[#d9d2c5]">
                <td className="px-3 py-0.5">{r.rate}%{!doc.inter_state && <span className="text-[#6b645a]"> ({r.rate / 2}% + {r.rate / 2}%)</span>}</td>
                <td className="border-l border-[#d9d2c5] px-2 text-right">{amt(r.taxable)}</td>
                {doc.inter_state ? <td className="border-l border-[#d9d2c5] px-2 text-right">{amt(r.igst)}</td>
                  : <><td className="border-l border-[#d9d2c5] px-2 text-right">{amt(r.cgst)}</td><td className="border-l border-[#d9d2c5] px-2 text-right">{amt(r.sgst)}</td></>}
                <td className="border-l border-[#d9d2c5] px-3 text-right font-semibold">{amt(r.cgst + r.sgst + r.igst)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-1 text-[#9a9387]">—</td></tr>}
          </tbody>
        </table>

        {doc.notes && (
          <div className="border-t border-[#1f1b16] px-3 py-1.5"><Label>Note</Label><div>{doc.notes}</div></div>
        )}

        {/* Terms | signature */}
        <div className="flex border-t border-[#1f1b16]">
          <div className="min-w-0 flex-1 px-3 py-2">
            {b.terms ? (
              <>
                <Label>Terms and conditions</Label>
                <div className="text-[10px] whitespace-pre-line text-[#4a443c]">{b.terms}</div>
              </>
            ) : <div className="text-[10px] text-[#6b645a]">Goods once sold will not be taken back.</div>}
            <div className="mt-2 text-[10px] text-[#4a443c]">Received the goods in good condition.<div className="mt-5 w-[200px] border-t border-[#9a9387] pt-0.5 text-[#6b645a]">Customer signature</div></div>
          </div>
          <div className="flex w-[300px] shrink-0 flex-col items-center justify-between border-l border-[#1f1b16] px-3 py-2 text-center">
            <div className="font-semibold">For {b.name}</div>
            {signatureUrl ? <img src={signatureUrl} alt="Signature" className="my-1 h-[56px] w-[150px] object-contain" /> : <div className="h-[60px]" />}
            <div className="text-[#4a443c]">Authorised signatory</div>
          </div>
        </div>
      </div>

      <div className="mt-1.5 flex justify-between px-1 text-[9.5px] text-[#6b645a]">
        <span>This is a computer-generated invoice. E. &amp; O.E.</span>
        <span>{doc.doc_no}</span>
      </div>
    </div>
  );
}

function Td({ i, r, className = '', children }: { i: number; r?: boolean; className?: string; children?: React.ReactNode }) {
  return <td className={`px-1.5 py-1 ${i ? 'border-l border-[#c9bfae]' : ''} ${r ? 'text-right' : ''} ${className}`}>{children}</td>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-0.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#8a6420] uppercase">{children}</div>;
}

function KV({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-[#6b645a]">{k}</span>
      <span className={bold ? 'font-bold' : 'font-semibold'}>{v}</span>
    </div>
  );
}

function Cell({ k, v, strong, left, top }: { k: string; v: string; strong?: boolean; left?: boolean; top?: boolean }) {
  return (
    <div className={`px-2.5 py-1.5 ${left ? 'border-l border-[#c9bfae]' : ''} ${top ? 'border-t border-[#c9bfae]' : ''}`}>
      <div className="text-[9.5px] text-[#6b645a]">{k}</div>
      <div className={strong ? 'text-[12px] font-bold' : 'font-semibold'}>{v}</div>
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
