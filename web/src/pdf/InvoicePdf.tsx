/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> is not an HTML image and has no alt prop */
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { taxByRate } from '@/lib/document';
import { formatAmount as amt } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';
import { amountInWords } from '@/lib/words';

// Built-in Helvetica has no ₹ glyph, so amounts are printed as plain numbers under "Rs." headings.
const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: 'Helvetica', color: '#111' },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  bold: { fontFamily: 'Helvetica-Bold' },
  title: { fontSize: 14, fontFamily: 'Helvetica-Bold', textAlign: 'center', marginVertical: 8 },
  box: { borderWidth: 1, borderColor: '#333', padding: 6 },
  th: { fontFamily: 'Helvetica-Bold', backgroundColor: '#eee', borderBottomWidth: 1, borderColor: '#333', paddingVertical: 3 },
  td: { borderBottomWidth: 0.5, borderColor: '#999', paddingVertical: 3 },
  cancelled: { position: 'absolute', top: 330, left: 90, fontSize: 64, color: '#d00', opacity: 0.25, transform: 'rotate(-30deg)' },
});

const COLS = [
  { key: 'sn', label: '#', w: '4%' }, { key: 'desc', label: 'Description', w: '28%' }, { key: 'hsn', label: 'HSN', w: '9%' },
  { key: 'qty', label: 'Qty', w: '9%', right: true }, { key: 'rate', label: 'Rate', w: '11%', right: true },
  { key: 'disc', label: 'Disc %', w: '7%', right: true }, { key: 'taxable', label: 'Taxable', w: '13%', right: true },
  { key: 'gst', label: 'GST %', w: '6%', right: true }, { key: 'tax', label: 'Tax', w: '13%', right: true },
] as const;

export type InvoicePdfProps = { doc: DocRow; business: Business; logo?: string; signature?: string; upiQr?: string };

export function InvoicePdf({ doc, business: b, logo, signature, upiQr }: InvoicePdfProps) {
  const n = (v: number) => Number(v);
  const taxRows = taxByRate(doc, doc.lines);
  const cell = (c: (typeof COLS)[number], v: string) => (
    <Text key={c.key} style={{ width: c.w, textAlign: 'right' in c ? 'right' : 'left', paddingHorizontal: 2 }}>{v}</Text>
  );

  return (
    <Document title={doc.doc_no} author={b.name}>
      <Page size="A4" style={s.page}>
        {doc.status === 'cancelled' && <Text style={s.cancelled}>CANCELLED</Text>}

        <View style={[s.row, { gap: 10 }]}>
          {logo && <Image src={logo} style={{ width: 70, height: 70, objectFit: 'contain' }} />}
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { fontSize: 16 }]}>{b.name}</Text>
            {b.address && <Text>{b.address}</Text>}
            <Text>{[b.city, b.pincode, stateName(b.state_code)].filter(Boolean).join(', ')}</Text>
            <Text>{[b.phone && `Phone: ${b.phone}`, b.email].filter(Boolean).join('  ·  ')}</Text>
            {b.gstin && <Text style={s.bold}>GSTIN: {b.gstin}</Text>}
          </View>
        </View>

        <Text style={s.title}>{doc.status === 'cancelled' ? 'TAX INVOICE (CANCELLED)' : 'TAX INVOICE'}</Text>

        <View style={[s.row, { gap: 8, marginBottom: 8 }]}>
          <View style={[s.box, { flex: 1 }]}>
            <Text style={s.bold}>Bill to</Text>
            <Text style={[s.bold, { fontSize: 11 }]}>{doc.party.name}</Text>
            {doc.party.address && <Text>{doc.party.address}</Text>}
            <Text>State: {stateName(doc.party.state_code)} ({doc.party.state_code})</Text>
            {doc.party.gstin && <Text>GSTIN: {doc.party.gstin}</Text>}
            {doc.party.phone && <Text>Phone: {doc.party.phone}</Text>}
          </View>
          <View style={[s.box, { width: 190 }]}>
            <Text>Invoice no: <Text style={s.bold}>{doc.doc_no}</Text></Text>
            <Text>Date: <Text style={s.bold}>{doc.date.split('-').reverse().join('-')}</Text></Text>
            <Text>Place of supply: {stateName(doc.place_of_supply ?? '')} ({doc.place_of_supply})</Text>
          </View>
        </View>

        <View style={[s.row, s.th]}>{COLS.map((c) => cell(c, c.label))}</View>
        {doc.lines.map((l, i) => (
          <View key={i} style={[s.row, s.td]} wrap={false}>
            {cell(COLS[0], String(i + 1))}
            {cell(COLS[1], l.description)}
            {cell(COLS[2], l.hsn ?? '')}
            {cell(COLS[3], `${n(l.qty)} ${l.unit}`)}
            {cell(COLS[4], amt(n(l.rate_paise)))}
            {cell(COLS[5], n(l.discount_pct) ? String(n(l.discount_pct)) : '')}
            {cell(COLS[6], amt(n(l.taxable_paise)))}
            {cell(COLS[7], String(l.gst_rate))}
            {cell(COLS[8], amt(n(l.cgst_paise) + n(l.sgst_paise) + n(l.igst_paise)))}
          </View>
        ))}

        <View style={[s.row, { marginTop: 8, gap: 8 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>Tax summary (Rs.)</Text>
            <View style={[s.row, s.th]}>
              {['GST %', 'Taxable', ...(doc.inter_state ? ['IGST'] : ['CGST', 'SGST'])].map((h) => <Text key={h} style={{ flex: 1, textAlign: 'right', paddingRight: 2 }}>{h}</Text>)}
            </View>
            {taxRows.map((r) => (
              <View key={r.rate} style={[s.row, s.td]}>
                {[`${r.rate}%`, amt(r.taxable), ...(doc.inter_state ? [amt(r.igst)] : [amt(r.cgst), amt(r.sgst)])].map((v, i) => (
                  <Text key={i} style={{ flex: 1, textAlign: 'right', paddingRight: 2 }}>{v}</Text>
                ))}
              </View>
            ))}
            <Text style={{ marginTop: 6 }}>Amount in words:</Text>
            <Text style={s.bold}>{amountInWords(n(doc.total_paise))}</Text>
          </View>
          <View style={{ width: 200 }}>
            {n(doc.freight_paise) > 0 && <Total label="Freight" v={amt(n(doc.freight_paise))} />}
            {n(doc.packing_paise) > 0 && <Total label="Packing" v={amt(n(doc.packing_paise))} />}
            {n(doc.bill_discount_paise) > 0 && <Total label="Discount" v={`-${amt(n(doc.bill_discount_paise))}`} />}
            <Total label="Taxable value" v={amt(n(doc.taxable_paise))} />
            {doc.inter_state ? <Total label="IGST" v={amt(n(doc.igst_paise))} />
              : <><Total label="CGST" v={amt(n(doc.cgst_paise))} /><Total label="SGST" v={amt(n(doc.sgst_paise))} /></>}
            <Total label="Round off" v={amt(n(doc.round_off_paise))} />
            <View style={[s.between, { borderTopWidth: 1, marginTop: 3, paddingTop: 3 }]}>
              <Text style={[s.bold, { fontSize: 12 }]}>Total Rs.</Text>
              <Text style={[s.bold, { fontSize: 12 }]}>{amt(n(doc.total_paise))}</Text>
            </View>
          </View>
        </View>

        <View style={[s.row, { marginTop: 12, gap: 8 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            {b.bank_name && (
              <>
                <Text style={s.bold}>Bank details</Text>
                <Text>{b.bank_name}{b.account_name ? ` · ${b.account_name}` : ''}</Text>
                {b.account_number && <Text>A/c: {b.account_number}</Text>}
                {b.ifsc && <Text>IFSC: {b.ifsc}</Text>}
              </>
            )}
            {doc.notes && <Text style={{ marginTop: 4 }}>Note: {doc.notes}</Text>}
            {b.terms && <Text style={{ marginTop: 4, color: '#444' }}>{b.terms}</Text>}
          </View>
          {upiQr && (
            <View style={{ alignItems: 'center' }}>
              <Image src={upiQr} style={{ width: 80, height: 80 }} />
              <Text>Scan to pay (UPI)</Text>
            </View>
          )}
          <View style={{ width: 150, alignItems: 'center' }}>
            <Text>For {b.name}</Text>
            {signature ? <Image src={signature} style={{ width: 110, height: 45, objectFit: 'contain', marginVertical: 4 }} /> : <View style={{ height: 50 }} />}
            <Text>Authorised Signatory</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

function Total({ label, v }: { label: string; v: string }) {
  return <View style={s.between}><Text>{label}</Text><Text>{v}</Text></View>;
}
