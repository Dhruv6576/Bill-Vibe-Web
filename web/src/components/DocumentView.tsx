import { formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';

/** On-screen read-only view of an invoice or purchase. */
export function DocumentView({ doc }: { doc: DocRow }) {
  const money = (p: number) => formatINR(Number(p));
  return (
    <div className="space-y-4">
      <div className="card grid gap-2 sm:grid-cols-2">
        <div>
          <div className="text-sm text-slate-500">Party</div>
          <div className="text-lg font-semibold">{doc.party.name}</div>
          {doc.party.gstin && <div>GSTIN {doc.party.gstin}</div>}
        </div>
        <div className="sm:text-right">
          <div>Date: <strong>{doc.date}</strong></div>
          {doc.place_of_supply && <div>Place of supply: {stateName(doc.place_of_supply)}</div>}
          {doc.supplier_bill_no && <div>Supplier bill: {doc.supplier_bill_no}</div>}
        </div>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Item</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">GST</th><th className="text-right">Taxable</th></tr></thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.description}{l.hsn ? <div className="text-sm text-slate-500">HSN {l.hsn}</div> : null}</td>
                <td className="text-right">{l.qty} {l.unit}</td>
                <td className="text-right">{money(l.rate_paise)}{Number(l.discount_pct) ? ` −${l.discount_pct}%` : ''}</td>
                <td className="text-right">{l.gst_rate}%</td>
                <td className="text-right">{money(l.taxable_paise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card ml-auto max-w-sm space-y-1">
        {Number(doc.freight_paise) > 0 && <Line label="Freight" v={money(doc.freight_paise)} />}
        {Number(doc.packing_paise) > 0 && <Line label="Packing" v={money(doc.packing_paise)} />}
        {Number(doc.bill_discount_paise) > 0 && <Line label="Bill discount" v={`−${money(doc.bill_discount_paise)}`} />}
        <Line label="Taxable value" v={money(doc.taxable_paise)} />
        {doc.inter_state ? <Line label="IGST" v={money(doc.igst_paise)} /> : <><Line label="CGST" v={money(doc.cgst_paise)} /><Line label="SGST" v={money(doc.sgst_paise)} /></>}
        <Line label="Round off" v={money(doc.round_off_paise)} />
        <div className="flex justify-between border-t pt-2 text-xl font-bold"><span>Total</span><span>{money(doc.total_paise)}</span></div>
      </div>
      {doc.notes && <p className="card">{doc.notes}</p>}
    </div>
  );
}

function Line({ label, v }: { label: string; v: string }) {
  return <div className="flex justify-between"><span>{label}</span><span>{v}</span></div>;
}
