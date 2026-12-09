/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> is not an HTML image and has no alt prop */
import { Document, Image, Page, Text, View } from '@react-pdf/renderer';
import { taxByRate } from '@/lib/document';
import { formatAmount as amt, formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';
import { amountInWords } from '@/lib/words';
import { formatTime } from '@/lib/month';
import { base as s, C, Field, Footer, Letterhead, pdfDate } from './theme';

const COLS = [
  { key: 'sn', label: '#', w: '4%' }, { key: 'desc', label: 'Description of goods', w: '29%' }, { key: 'hsn', label: 'HSN', w: '9%' },
  { key: 'qty', label: 'Qty', w: '9%', right: true }, { key: 'rate', label: 'Rate', w: '11%', right: true },
  { key: 'disc', label: 'Disc%', w: '6%', right: true }, { key: 'taxable', label: 'Taxable value', w: '13%', right: true },
  { key: 'gst', label: 'GST', w: '6%', right: true }, { key: 'amount', label: 'Amount', w: '13%', right: true },
] as const;

export type InvoicePdfProps = { doc: DocRow; business: Business; logo?: string; signature?: string; upiQr?: string };

export function InvoicePdf({ doc, business: b, logo, signature, upiQr }: InvoicePdfProps) {
  const n = (v: number) => Number(v);
  const cancelled = doc.status === 'cancelled';
  const taxRows = taxByRate(doc, doc.lines);
  const units = new Set(doc.lines.map((l) => l.unit));
  const totalQty = doc.lines.reduce((t, l) => t + n(l.qty), 0);
  const gst = b.gst_registered !== false;
  const money = doc.show_amounts !== false;
  const bank = doc.show_bank !== false;
  const title = `${gst ? 'TAX INVOICE' : 'INVOICE'}${cancelled ? ' (CANCELLED)' : ''}`;
  // Without prices only #, description, HSN and qty print; a shop without GSTIN (H&D) drops the tax columns and HSN.
  const cols = COLS.filter((c) => (money || ['sn', 'desc', 'hsn', 'qty'].includes(c.key)) && (gst || !['taxable', 'gst', 'hsn'].includes(c.key)));
  const cell = (c: (typeof COLS)[number], v: string, bold = false) => (
    <Text key={c.key} style={[c.key === 'desc' ? { flex: 1 } : { width: c.w }, { textAlign: 'right' in c ? 'right' : 'left', paddingHorizontal: 3 }, bold ? s.bold : {}]}>{v}</Text>
  );

  return (
    <Document title={doc.doc_no} author={b.name} subject={`${gst ? 'Tax invoice' : 'Invoice'} ${doc.doc_no}`}>
      <Page size="A4" style={s.page}>
        {cancelled && <Text style={s.watermark} fixed>CANCELLED</Text>}
        <View style={s.body}>
        <Letterhead b={b} logo={logo} title={title} note="Original for recipient" />

        {/* Bill to + invoice details */}
        <View style={[s.row, { gap: 14, marginTop: 12, marginBottom: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>BILL TO</Text>
            <Text style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 2 }}>{doc.party.name}</Text>
            {doc.party.address && <Text>{doc.party.address}</Text>}
            <Text>{stateName(doc.party.state_code)} ({doc.party.state_code})</Text>
            {gst && <Text style={s.semi}>{doc.party.gstin ? `GSTIN ${doc.party.gstin}` : 'Unregistered (no GSTIN)'}</Text>}
            {doc.party.phone && <Text style={s.muted}>Phone {doc.party.phone}</Text>}
          </View>
          <View style={{ width: 205, borderLeftWidth: 2.5, borderColor: C.gold, paddingLeft: 10 }}>
            <Field label="Invoice no." value={doc.doc_no ?? ''} strong />
            <Field label="Date" value={pdfDate(doc.date)} />
            {doc.due_date && <Field label="Payment due" value={pdfDate(doc.due_date)} color={C.red} strong />}
            {doc.created_at && <Field label="Time" value={formatTime(doc.created_at)} />}
            <Field label="Place of supply" value={`${stateName(doc.place_of_supply ?? '')} (${doc.place_of_supply})`} />
            {gst && money && <Field label="Tax" value={doc.inter_state ? 'IGST' : 'CGST + SGST'} />}
          </View>
        </View>

        {/* Lines */}
        <View style={s.th} fixed>{cols.map((c) => cell(c, c.label))}</View>
        {doc.lines.map((l, i) => {
          const v: Record<string, string> = {
            sn: String(i + 1), desc: l.description, hsn: l.hsn ?? '', qty: `${n(l.qty)} ${l.unit}`, rate: amt(n(l.rate_paise)),
            disc: n(l.discount_pct) ? String(n(l.discount_pct)) : '', taxable: amt(n(l.taxable_paise)), gst: `${l.gst_rate}%`,
            amount: amt(n(l.taxable_paise) + n(l.cgst_paise) + n(l.sgst_paise) + n(l.igst_paise)),
          };
          return <View key={i} style={[s.td, { fontSize: 9.4, fontWeight: 600 }]} wrap={false}>{cols.map((c) => cell(c, v[c.key], c.key === 'desc' || c.key === 'amount'))}</View>;
        })}
        <View style={[s.row, { borderBottomWidth: 0.9, borderColor: C.ink, paddingVertical: 4 }]} wrap={false}>
          {cell(COLS[0], '')}
          {cell(COLS[1], `${doc.lines.length} ${doc.lines.length === 1 ? 'item' : 'items'}`, true)}
          {gst && cell(COLS[2], '')}
          {cell(COLS[3], units.size === 1 ? `${totalQty} ${[...units][0]}` : '', true)}
        </View>

        {doc.parcels && doc.parcels.length > 0 && (
          <View style={{ marginTop: 10 }} wrap={false}>
            <Text style={s.label}>PACKING: {doc.parcels.length} {doc.parcels.length === 1 ? 'PARCEL' : 'PARCELS'}</Text>
            {doc.parcels.map((p, i) => (
              <View key={i} style={[s.row, { paddingVertical: 2, borderBottomWidth: 0.4, borderColor: C.line }]}>
                <Text style={[s.semi, { width: '14%' }]}>Parcel {i + 1}</Text>
                <Text style={{ flex: 1 }}>{p.map((e) => { const l = doc.lines[e.line - 1]; return l ? `${l.description} × ${e.qty} ${l.unit}` : ''; }).filter(Boolean).join(',  ')}</Text>
                <Text style={{ width: '14%', textAlign: 'right' }}>{p.reduce((t, e) => t + e.qty, 0)} pcs</Text>
              </View>
            ))}
          </View>
        )}

        {/* Words + tax summary | totals */}
        {money && <View style={[s.row, { marginTop: 10, gap: 16 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>AMOUNT IN WORDS</Text>
            <Text style={[s.semi, { marginBottom: 8 }]}>{amountInWords(n(doc.total_paise))}</Text>
            {gst && <>
            <Text style={s.label}>TAX SUMMARY</Text>
            <View style={[s.row, { borderBottomWidth: 0.6, borderColor: C.ink, paddingBottom: 2 }]}>
              {['Rate', 'Taxable', ...(doc.inter_state ? ['IGST'] : ['CGST', 'SGST']), 'Total tax'].map((h) => (
                <Text key={h} style={[s.semi, { flex: 1, textAlign: h === 'Rate' ? 'left' : 'right' }]}>{h}</Text>
              ))}
            </View>
            {taxRows.map((r) => (
              <View key={r.rate} style={[s.row, { paddingVertical: 2, borderBottomWidth: 0.4, borderColor: C.line }]}>
                {[`${r.rate}%`, amt(r.taxable), ...(doc.inter_state ? [amt(r.igst)] : [amt(r.cgst), amt(r.sgst)]), amt(r.cgst + r.sgst + r.igst)].map((v, i) => (
                  <Text key={i} style={{ flex: 1, textAlign: i === 0 ? 'left' : 'right' }}>{v}</Text>
                ))}
              </View>
            ))}
            </>}
          </View>
          <View style={{ width: 205 }}>
            {n(doc.freight_paise) > 0 && <Field label="Freight" value={amt(n(doc.freight_paise))} />}
            {n(doc.packing_paise) > 0 && <Field label="Packing" value={amt(n(doc.packing_paise))} />}
            {n(doc.bill_discount_paise) > 0 && <Field label="Discount" value={`-${amt(n(doc.bill_discount_paise))}`} />}
            <Field label={gst ? 'Taxable value' : 'Sub total'} value={amt(n(doc.taxable_paise))} />
            {!gst ? null : doc.inter_state
              ? <Field label="IGST" value={amt(n(doc.igst_paise))} />
              : <><Field label="CGST" value={amt(n(doc.cgst_paise))} /><Field label="SGST" value={amt(n(doc.sgst_paise))} /></>}
            {n(doc.round_off_paise) !== 0 && <Field label="Round off" value={amt(n(doc.round_off_paise))} />}
            <View style={[s.between, { marginTop: 5, backgroundColor: C.ink, color: '#fff', paddingVertical: 6, paddingHorizontal: 8 }]}>
              <Text style={[s.bold, { fontSize: 11 }]}>Total</Text>
              <Text style={[s.bold, { fontSize: 13 }]}>{formatINR(n(doc.total_paise))}</Text>
            </View>
          </View>
        </View>}

        {doc.notes && (
          <View style={{ marginTop: 10 }} wrap={false}>
            <Text style={s.label}>NOTE</Text>
            <Text>{doc.notes}</Text>
          </View>
        )}

        {/* Bank, UPI, terms | signature */}
        <View style={[s.row, { marginTop: 14, gap: 14, borderTopWidth: 0.6, borderColor: C.line, paddingTop: 10 }]} wrap={false}>
          <View style={{ flex: 1, gap: 8 }}>
            {b.bank_name && bank && (
              <View>
                <Text style={s.label}>BANK DETAILS</Text>
                <Text style={s.semi}>{b.account_name ?? b.name}</Text>
                <Text>{b.bank_name}</Text>
                {b.account_number && <Text>A/c no. {b.account_number}</Text>}
                {b.ifsc && <Text>IFSC {b.ifsc}</Text>}
              </View>
            )}
            {b.terms && (
              <View>
                <Text style={s.label}>TERMS AND CONDITIONS</Text>
                <Text style={[s.muted, { fontSize: 7.6 }]}>{b.terms}</Text>
              </View>
            )}
          </View>
          {upiQr && money && bank && (
            <View style={{ alignItems: 'center', width: 110 }}>
              <Image src={upiQr} style={{ width: 82, height: 82 }} />
              <Text style={[s.muted, { fontSize: 7.2, textAlign: 'center' }]}>Scan to pay {formatINR(n(doc.total_paise))} by UPI</Text>
            </View>
          )}
          <View style={{ width: 165, alignItems: 'center' }}>
            <Text style={s.semi}>For {b.name}</Text>
            {/* The signature sits just above the line, as if signed on it. */}
            <View style={{ height: 50, width: '100%', marginTop: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
              {signature && <Image src={signature} style={{ maxHeight: 50, maxWidth: 130, objectFit: 'contain' }} />}
            </View>
            <Text style={[s.muted, { borderTopWidth: 0.6, borderColor: C.ink, paddingTop: 3, marginTop: 3, width: '100%', textAlign: 'center' }]}>Authorised signatory</Text>
          </View>
        </View>

        </View>
        <Footer left={`${doc.doc_no}    This is a computer-generated invoice. E. & O.E.`} />
      </Page>
    </Document>
  );
}
