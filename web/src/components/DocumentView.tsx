import Link from 'next/link';
import { formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';

/** On-screen read-only view of an invoice or purchase, laid out like the paper bill. */
export function DocumentView({ doc }: { doc: DocRow }) {
  const money = (p: number) => formatINR(Number(p));
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-white">
      <div className="grid gap-4 border-b border-border p-4 sm:grid-cols-2 sm:p-5">
        <div>
          <div className="text-sm text-muted-foreground">{doc.doc_no ? 'Billed to' : 'Supplier'}</div>
          <Link href={`/parties/${doc.party_id}`} className="text-lg font-semibold hover:underline">{doc.party.name}</Link>
          <div className="text-muted-foreground">{doc.party.gstin ? `GSTIN ${doc.party.gstin}` : 'No GSTIN'}</div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:text-right">
          {doc.place_of_supply && <><dt className="text-muted-foreground">Place of supply</dt><dd className="font-medium">{stateName(doc.place_of_supply)}</dd></>}
          <dt className="text-muted-foreground">Tax</dt><dd className="font-medium">{doc.inter_state ? 'IGST (other state)' : 'CGST + SGST'}</dd>
          {doc.supplier_bill_no && <><dt className="text-muted-foreground">Supplier bill</dt><dd className="font-medium">{doc.supplier_bill_no}</dd></>}
        </dl>
      </div>

      {/* Phone: one block per line */}
      <ul className="divide-y divide-border sm:hidden">
        {doc.lines.map((l, i) => (
          <li key={i} className="space-y-1 px-4 py-3">
            <div className="flex justify-between gap-3">
              <span className="font-semibold">{l.description}</span>
              <span className="num font-semibold">{money(l.taxable_paise)}</span>
            </div>
            <div className="num text-sm text-muted-foreground">
              {Number(l.qty)} {l.unit} × {money(l.rate_paise)}{Number(l.discount_pct) ? ` − ${l.discount_pct}%` : ''}, GST {l.gst_rate}%{l.hsn ? `, HSN ${l.hsn}` : ''}
            </div>
          </li>
        ))}
      </ul>

      {/* PC: table */}
      <table className="table hidden sm:table">
        <thead><tr><th className="w-8">#</th><th>Item</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">GST</th><th className="text-right">Taxable</th></tr></thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i}>
              <td className="text-muted-foreground">{i + 1}</td>
              <td>{l.description}{l.hsn ? <div className="text-sm text-muted-foreground">HSN {l.hsn}</div> : null}</td>
              <td className="num text-right whitespace-nowrap">{Number(l.qty)} {l.unit}</td>
              <td className="num text-right whitespace-nowrap">{money(l.rate_paise)}{Number(l.discount_pct) ? <div className="text-sm text-muted-foreground">−{l.discount_pct}%</div> : null}</td>
              <td className="num text-right">{l.gst_rate}%</td>
              <td className="num text-right font-medium">{money(l.taxable_paise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-col gap-4 border-t border-border bg-muted/40 p-4 sm:flex-row sm:justify-between sm:p-5">
        <div className="text-muted-foreground sm:max-w-sm">{doc.notes}</div>
        <dl className="num w-full space-y-1 sm:max-w-xs">
          {Number(doc.freight_paise) > 0 && <Line label="Freight" v={money(doc.freight_paise)} />}
          {Number(doc.packing_paise) > 0 && <Line label="Packing" v={money(doc.packing_paise)} />}
          {Number(doc.bill_discount_paise) > 0 && <Line label="Bill discount" v={`−${money(doc.bill_discount_paise)}`} />}
          <Line label="Taxable value" v={money(doc.taxable_paise)} />
          {doc.inter_state ? <Line label="IGST" v={money(doc.igst_paise)} /> : <><Line label="CGST" v={money(doc.cgst_paise)} /><Line label="SGST" v={money(doc.sgst_paise)} /></>}
          {Number(doc.round_off_paise) !== 0 && <Line label="Round off" v={money(doc.round_off_paise)} />}
          <div className="flex justify-between border-t border-border pt-2 text-xl font-semibold"><dt>Total</dt><dd>{money(doc.total_paise)}</dd></div>
        </dl>
      </div>
    </article>
  );
}

function Line({ label, v }: { label: string; v: string }) {
  return <div className="flex justify-between"><dt className="text-muted-foreground">{label}</dt><dd>{v}</dd></div>;
}
