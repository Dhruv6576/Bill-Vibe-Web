import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { formatAmount as amt } from '@/lib/gst';
import type { Business, Party } from '@/lib/types';

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: 'Helvetica' },
  bold: { fontFamily: 'Helvetica-Bold' },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderColor: '#999', paddingVertical: 3 },
  th: { flexDirection: 'row', backgroundColor: '#eee', borderBottomWidth: 1, paddingVertical: 3, fontFamily: 'Helvetica-Bold' },
});
const W = ['14%', '38%', '16%', '16%', '16%'];
const fmtDate = (d: string) => d.split('-').reverse().join('-');
const side = (p: number) => (p > 0 ? 'to receive' : p < 0 ? 'to pay' : 'settled');

export type StatementRow = { date: string; particulars: string; debit: number; credit: number; balance: number };

export function StatementPdf({ business, party, from, to, opening, rows, closing }: {
  business: Business; party: Party; from: string; to: string; opening: number; rows: StatementRow[]; closing: number;
}) {
  const cells = (v: string[], bold = false) => v.map((x, i) => (
    <Text key={i} style={[{ width: W[i], textAlign: i >= 2 ? 'right' : 'left', paddingHorizontal: 2 }, bold ? s.bold : {}]}>{x}</Text>
  ));
  return (
    <Document title={`Statement ${party.name}`} author={business.name}>
      <Page size="A4" style={s.page}>
        <Text style={[s.bold, { fontSize: 14 }]}>{business.name}</Text>
        {business.gstin && <Text>GSTIN: {business.gstin}</Text>}
        <Text style={[s.bold, { fontSize: 12, marginTop: 10 }]}>Account statement: {party.name}</Text>
        <Text style={{ marginBottom: 8 }}>From {fmtDate(from)} to {fmtDate(to)} · Amounts in Rs.</Text>
        <View style={s.th}>{cells(['Date', 'Particulars', 'Debit', 'Credit', 'Balance'])}</View>
        <View style={s.row}>{cells(['', 'Opening balance', '', '', amt(opening)], true)}</View>
        {rows.map((r, i) => (
          <View key={i} style={s.row} wrap={false}>
            {cells([fmtDate(r.date), r.particulars, r.debit ? amt(r.debit) : '', r.credit ? amt(r.credit) : '', amt(r.balance)])}
          </View>
        ))}
        <Text style={[s.bold, { fontSize: 11, marginTop: 10 }]}>Closing balance: Rs. {amt(Math.abs(closing))} ({side(closing)})</Text>
      </Page>
    </Document>
  );
}
