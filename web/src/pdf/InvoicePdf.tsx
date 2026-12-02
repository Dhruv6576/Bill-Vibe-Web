/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> is not an HTML image and has no alt prop */
import { Document, Image, Page, Text, View } from '@react-pdf/renderer';
import type { Style } from '@react-pdf/stylesheet';
import { taxByRate } from '@/lib/document';
import { formatAmount as amt, formatINR } from '@/lib/gst';
import type { DocRow } from '@/lib/queries';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';
import { amountInWords } from '@/lib/words';
import { base as s, C, pdfDate } from './theme';

// Same boxed layout as src/components/InvoicePaper.tsx (794px sheet = 595pt page, so px * 0.75).
const COLS = [
  { label: '#', w: '4%' }, { label: 'Description of goods', w: '30%' }, { label: 'HSN/SAC', w: '10%' },
  { label: 'Qty', w: '9%', r: true }, { label: 'Rate', w: '10%', r: true }, { label: 'Disc%', w: '6%', r: true },
  { label: 'Taxable value', w: '12%', r: true }, { label: 'GST', w: '6%', r: true }, { label: 'Amount', w: '13%', r: true },
] as const;
const MIN_ROWS = 17;
const RULE = '#c9bfae';
const SIDE = 225; // right column width, pt
const B = 0.8; // outer border width

export type InvoicePdfProps = { doc: DocRow; business: Business; logo?: string; signature?: string; upiQr?: string };

export function InvoicePdf({ doc, business: b, logo, signature, upiQr }: InvoicePdfProps) {
  const n = (v: number) => Number(v);
  const cancelled = doc.status === 'cancelled';
  const taxRows = taxByRate(doc, doc.lines);
  const units = new Set(doc.lines.map((l) => l.unit));
  const totalQty = doc.lines.reduce((t, l) => t + n(l.qty), 0);
  const totalTax = n(doc.cgst_paise) + n(doc.sgst_paise) + n(doc.igst_paise);
  const charges = n(doc.freight_paise) + n(doc.packing_paise);
  const place = [b.city, b.pincode && `- ${b.pincode}`].filter(Boolean).join(' ');

  const cell = (i: number, v: string, extra: Style = {}) => (
    <Text key={i} style={[{ width: COLS[i].w, paddingHorizontal: 4, textAlign: 'r' in COLS[i] ? 'right' : 'left' }, i ? { borderLeftWidth: 0.5, borderColor: RULE } : {}, extra]}>{v}</Text>
  );
  const top: Style = { borderTopWidth: B, borderColor: C.ink };

  return (
    <Document title={doc.doc_no} author={b.name} subject={`Tax invoice ${doc.doc_no}`}>
      <Page size="A4" style={[s.page, { paddingTop: 22, paddingHorizontal: 26, paddingBottom: 36, fontSize: 8.2 }]}>
        {cancelled && <Text style={s.watermark} fixed>CANCELLED</Text>}

        <View style={{ borderWidth: B, borderColor: C.ink }}>
          {/* Title strip */}
          <View style={[s.between, { backgroundColor: C.ink, paddingVertical: 4, paddingHorizontal: 8, alignItems: 'center' }]}>
            <Text style={{ color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: 2 }}>{cancelled ? 'TAX INVOICE (CANCELLED)' : 'TAX INVOICE'}</Text>
            <Text style={{ color: '#e8d3a5', fontSize: 7, letterSpacing: 0.6 }}>ORIGINAL FOR RECIPIENT</Text>
          </View>

          {/* Seller */}
          <View style={[s.row, { padding: 8, gap: 10, alignItems: 'flex-start' }]}>
            {logo && <Image src={logo} style={{ width: 52, height: 52, objectFit: 'contain' }} />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: 700 }}>{b.name}</Text>
              {b.tagline && <Text style={{ fontSize: 9, fontStyle: 'italic', color: C.gold }}>{b.tagline}</Text>}
              <Text style={{ color: '#4a443c', marginTop: 3 }}>{[b.address, place].filter(Boolean).join(', ')}</Text>
              <Text style={{ color: '#4a443c' }}>{[b.phone && `Phone ${b.phone}`, b.email].filter(Boolean).join('   |   ')}</Text>
            </View>
            <View style={{ width: 172, borderLeftWidth: 0.5, borderColor: C.line, paddingLeft: 8, gap: 1 }}>
              {b.gstin && <KV k="GSTIN" v={b.gstin} bold />}
              {b.pan && <KV k="PAN" v={b.pan} />}
              <KV k="State" v={`${stateName(b.state_code)} (${b.state_code})`} />
              {b.contact_person && <KV k="Contact" v={b.contact_person} />}
            </View>
          </View>

          {/* Buyer | invoice details */}
          <View style={[s.row, top]}>
            <View style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 6 }}>
              <Label>BILL TO</Label>
              <Text style={{ fontSize: 10.5, fontWeight: 700 }}>{doc.party.name}</Text>
              {doc.party.address && <Text style={{ color: '#4a443c' }}>{doc.party.address}</Text>}
              <View style={[s.row, { columnGap: 12, marginTop: 3, flexWrap: 'wrap' }]}>
                <Text><Text style={s.muted}>GSTIN </Text><Text style={s.bold}>{doc.party.gstin ?? 'Unregistered'}</Text></Text>
                <Text><Text style={s.muted}>State </Text>{stateName(doc.party.state_code)} ({doc.party.state_code})</Text>
                {doc.party.phone && <Text><Text style={s.muted}>Phone </Text>{doc.party.phone}</Text>}
              </View>
            </View>
            <View style={{ width: SIDE, borderLeftWidth: B, borderColor: C.ink }}>
              <View style={s.row}>
                <Box k="Invoice no." v={doc.doc_no ?? ''} strong />
                <Box k="Invoice date" v={pdfDate(doc.date)} strong left />
              </View>
              <View style={[s.row, { borderTopWidth: 0.5, borderColor: RULE }]}>
                <Box k="Place of supply" v={`${stateName(doc.place_of_supply ?? '')} (${doc.place_of_supply})`} />
                <Box k="Tax type" v={doc.inter_state ? 'IGST (inter-state)' : 'CGST + SGST'} left />
              </View>
            </View>
          </View>

          {/* Lines */}
          <View style={[s.row, top, { backgroundColor: C.goldSoft, borderBottomWidth: B, paddingVertical: 4, fontWeight: 600, fontSize: 7.8 }]} fixed>
            {COLS.map((c, i) => cell(i, c.label))}
          </View>
          {doc.lines.map((l, i) => (
            <View key={i} style={[s.row, { paddingVertical: 3 }]} wrap={false}>
              {cell(0, String(i + 1))}
              {cell(1, l.description, s.semi)}
              {cell(2, l.hsn ?? '')}
              {cell(3, `${n(l.qty)} ${l.unit}`)}
              {cell(4, amt(n(l.rate_paise)))}
              {cell(5, n(l.discount_pct) ? String(n(l.discount_pct)) : '')}
              {cell(6, amt(n(l.taxable_paise)))}
              {cell(7, `${l.gst_rate}%`)}
              {cell(8, amt(n(l.taxable_paise) + n(l.cgst_paise) + n(l.sgst_paise) + n(l.igst_paise)), s.semi)}
            </View>
          ))}
          {charges > 0 && (
            <View style={[s.row, { paddingVertical: 3, color: '#4a443c' }]} wrap={false}>
              {COLS.map((_, i) => cell(i, i === 1 ? [n(doc.freight_paise) > 0 && 'Freight', n(doc.packing_paise) > 0 && 'Packing'].filter(Boolean).join(' and ') : i === 6 ? amt(charges) : ''))}
            </View>
          )}
          {doc.lines.length < MIN_ROWS && (
            <View style={[s.row, { height: (MIN_ROWS - doc.lines.length) * 18 }]}>{COLS.map((_, i) => cell(i, ''))}</View>
          )}
          <View style={[s.row, top, { borderBottomWidth: B, backgroundColor: '#faf6ee', paddingVertical: 4, fontWeight: 600 }]} wrap={false}>
            {cell(0, '')}
            {cell(1, `Total (${doc.lines.length} ${doc.lines.length === 1 ? 'item' : 'items'})`)}
            {cell(2, '')}
            {cell(3, units.size === 1 ? `${totalQty} ${[...units][0]}` : String(totalQty))}
            {cell(4, '')}{cell(5, '')}
            {cell(6, amt(n(doc.taxable_paise)))}
            {cell(7, '')}
            {cell(8, amt(n(doc.taxable_paise) + totalTax))}
          </View>

          <View wrap={false}>
            {/* Words, bank, UPI | totals */}
            <View style={s.row}>
              <View style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 6, gap: 7 }}>
                <View>
                  <Label>AMOUNT IN WORDS</Label>
                  <Text style={s.semi}>{amountInWords(n(doc.total_paise))}</Text>
                </View>
                {(b.bank_name || upiQr) && (
                  <View style={[s.row, { gap: 10 }]}>
                    {b.bank_name && (
                      <View style={{ flex: 1 }}>
                        <Label>BANK DETAILS</Label>
                        <Pair k="Account name" v={b.account_name ?? b.name} bold />
                        <Pair k="Bank" v={b.bank_name} />
                        {b.account_number && <Pair k="A/c no." v={b.account_number} bold />}
                        {b.ifsc && <Pair k="IFSC" v={b.ifsc} />}
                      </View>
                    )}
                    {upiQr && (
                      <View style={{ width: 78, alignItems: 'center' }}>
                        <Image src={upiQr} style={{ width: 66, height: 66 }} />
                        <Text style={[s.muted, { fontSize: 6.8 }]}>Scan to pay by UPI</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
              <View style={{ width: SIDE, borderLeftWidth: B, borderColor: C.ink, justifyContent: 'space-between' }}>
                <View style={{ paddingHorizontal: 8, paddingVertical: 6, gap: 1.5 }}>
                  {n(doc.bill_discount_paise) > 0 && <KV k="Discount" v={`-${amt(n(doc.bill_discount_paise))}`} />}
                  <KV k="Taxable value" v={amt(n(doc.taxable_paise))} />
                  {doc.inter_state ? <KV k="IGST" v={amt(n(doc.igst_paise))} />
                    : <><KV k="CGST" v={amt(n(doc.cgst_paise))} /><KV k="SGST" v={amt(n(doc.sgst_paise))} /></>}
                  {n(doc.round_off_paise) !== 0 && <KV k="Round off" v={amt(n(doc.round_off_paise))} />}
                </View>
                <View style={[s.between, { backgroundColor: C.ink, paddingVertical: 5, paddingHorizontal: 8, alignItems: 'center' }]}>
                  <Text style={{ color: '#fff', fontWeight: 700, fontSize: 9, letterSpacing: 1.2 }}>GRAND TOTAL</Text>
                  <Text style={{ color: '#fff', fontWeight: 700, fontSize: 12.5 }}>{formatINR(n(doc.total_paise))}</Text>
                </View>
              </View>
            </View>

            {/* Tax summary */}
            <View style={[s.row, top, { backgroundColor: C.goldSoft, paddingVertical: 2.5, fontWeight: 600, fontSize: 7.8 }]}>
              {['GST rate', 'Taxable value', ...(doc.inter_state ? ['IGST'] : ['CGST', 'SGST']), 'Total tax'].map((h, i) => (
                <Text key={h} style={[{ flex: 1, paddingHorizontal: 8, textAlign: i ? 'right' : 'left' }, i ? { borderLeftWidth: 0.5, borderColor: RULE } : {}]}>{h}</Text>
              ))}
            </View>
            {taxRows.map((r) => (
              <View key={r.rate} style={[s.row, { borderTopWidth: 0.5, borderColor: C.line, paddingVertical: 2, fontSize: 7.8 }]}>
                {[`${r.rate}%${doc.inter_state ? '' : ` (${r.rate / 2}% + ${r.rate / 2}%)`}`, amt(r.taxable),
                  ...(doc.inter_state ? [amt(r.igst)] : [amt(r.cgst), amt(r.sgst)]), amt(r.cgst + r.sgst + r.igst)].map((v, i, a) => (
                  <Text key={i} style={[{ flex: 1, paddingHorizontal: 8, textAlign: i ? 'right' : 'left' }, i ? { borderLeftWidth: 0.5, borderColor: C.line } : {}, i === a.length - 1 ? s.semi : {}]}>{v}</Text>
                ))}
              </View>
            ))}

            {doc.notes && (
              <View style={[top, { paddingHorizontal: 8, paddingVertical: 4 }]}><Label>NOTE</Label><Text>{doc.notes}</Text></View>
            )}

            {/* Terms | signature */}
            <View style={[s.row, top]}>
              <View style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 6 }}>
                {b.terms ? (
                  <>
                    <Label>TERMS AND CONDITIONS</Label>
                    <Text style={{ fontSize: 7.4, color: '#4a443c' }}>{b.terms}</Text>
                  </>
                ) : <Text style={[s.muted, { fontSize: 7.4 }]}>Goods once sold will not be taken back.</Text>}
                <Text style={{ fontSize: 7.4, color: '#4a443c', marginTop: 8 }}>Received the goods in good condition.</Text>
                <Text style={[s.muted, { fontSize: 7.4, marginTop: 16, width: 150, borderTopWidth: 0.5, borderColor: '#9a9387', paddingTop: 1 }]}>Customer signature</Text>
              </View>
              <View style={{ width: SIDE, borderLeftWidth: B, borderColor: C.ink, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={s.semi}>For {b.name}</Text>
                {signature ? <Image src={signature} style={{ width: 112, height: 42, objectFit: 'contain', marginVertical: 3 }} /> : <View style={{ height: 46 }} />}
                <Text style={{ color: '#4a443c' }}>Authorised signatory</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={[s.footer, { left: 26, right: 26, bottom: 16 }]} fixed>
          <Text>This is a computer-generated invoice. E. &amp; O.E.   {doc.doc_no}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={{ fontSize: 7, fontWeight: 600, letterSpacing: 0.6, color: '#8a6420', marginBottom: 1.5 }}>{children}</Text>;
}

function KV({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <View style={s.between}>
      <Text style={s.muted}>{k}</Text>
      <Text style={bold ? s.bold : s.semi}>{v}</Text>
    </View>
  );
}

function Pair({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.muted, { width: 60 }]}>{k}</Text>
      <Text style={bold ? s.semi : {}}>{v}</Text>
    </View>
  );
}

function Box({ k, v, strong, left }: { k: string; v: string; strong?: boolean; left?: boolean }) {
  return (
    <View style={[{ flex: 1, paddingHorizontal: 7, paddingVertical: 4 }, left ? { borderLeftWidth: 0.5, borderColor: RULE } : {}]}>
      <Text style={[s.muted, { fontSize: 7 }]}>{k}</Text>
      <Text style={strong ? { fontWeight: 700, fontSize: 9 } : s.semi}>{v}</Text>
    </View>
  );
}
