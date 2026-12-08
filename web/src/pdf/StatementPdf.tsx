import { Document, Page, Text, View } from '@react-pdf/renderer';
import { formatAmount as amt, formatINR } from '@/lib/gst';
import { stateName } from '@/lib/states';
import type { Business, Party } from '@/lib/types';
import { base as s, C, Field, Footer, Letterhead, pdfDate } from './theme';

const W = ['14%', '38%', '16%', '16%', '16%'];
const GU_NOTE = 'Dr: પાર્ટી પાસેથી લેવાની રકમ. Cr: પાર્ટીને ચૂકવવાની રકમ. કોઈ પણ તફાવત હોય તો 7 દિવસમાં જણાવવા વિનંતી.';
/** Accounting style: Dr = they owe us, Cr = we owe them. */
const drcr = (p: number) => (p === 0 ? amt(0) : `${amt(Math.abs(p))} ${p > 0 ? 'Dr' : 'Cr'}`);

export type StatementRow = { date: string; particulars: string; items?: string | null; debit: number; credit: number; balance: number };

export function StatementPdf({ business, party, from, to, opening, openingDate, rows, closing, logo }: {
  business: Business; party: Party; from: string; to: string; opening: number; openingDate?: string; rows: StatementRow[]; closing: number; logo?: string;
}) {
  const cells = (v: string[], bold = false, items?: string | null) => v.map((x, i) => (
    <View key={i} style={{ width: W[i], paddingHorizontal: 3 }}>
      <Text style={[{ textAlign: i >= 2 ? 'right' : 'left' }, bold ? s.semi : {}]}>{x}</Text>
      {i === 1 && items && <Text style={[s.muted, { fontSize: 7.4, marginTop: 1 }]}>{items}</Text>}
    </View>
  ));
  const debit = rows.reduce((t, r) => t + r.debit, 0);
  const credit = rows.reduce((t, r) => t + r.credit, 0);
  return (
    <Document title={`Statement ${party.name}`} author={business.name}>
      <Page size="A4" style={s.page}>
        <View style={s.body}>
        <Letterhead b={business} logo={logo} title="ACCOUNT STATEMENT" note={`${pdfDate(from)} to ${pdfDate(to)}`} />

        <View style={[s.row, { gap: 14, marginTop: 12, marginBottom: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>PARTY</Text>
            <Text style={{ fontSize: 11.5, fontWeight: 700 }}>{party.name}</Text>
            {party.address && <Text>{party.address}</Text>}
            <Text>{stateName(party.state_code)} ({party.state_code})</Text>
            {party.gstin && <Text style={s.semi}>GSTIN {party.gstin}</Text>}
          </View>
          <View style={{ width: 205, borderLeftWidth: 2.5, borderColor: C.gold, paddingLeft: 10 }}>
            <Field label="Opening balance" value={drcr(opening)} />
            <Field label="Total debit" value={amt(debit)} />
            <Field label="Total credit" value={amt(credit)} />
            <Field label="Closing balance" value={drcr(closing)} strong />
          </View>
        </View>

        <View style={s.th} fixed>{cells(['Date', 'Particulars', 'Debit', 'Credit', 'Balance'])}</View>
        <View style={s.td}>{cells([openingDate ? pdfDate(openingDate) : '', 'Opening balance', '', '', drcr(opening)], true)}</View>
        {rows.map((r, i) => (
          <View key={i} style={s.td} wrap={false}>
            {cells([pdfDate(r.date), r.particulars, r.debit ? amt(r.debit) : '', r.credit ? amt(r.credit) : '', drcr(r.balance)], false, r.items)}
          </View>
        ))}
        <View style={[s.row, { borderBottomWidth: 0.9, borderColor: C.ink, paddingVertical: 4 }]} wrap={false}>
          {cells(['', 'Total', amt(debit), amt(credit), ''], true)}
        </View>

        <View style={[s.between, { marginTop: 12, backgroundColor: C.ink, color: '#fff', paddingVertical: 7, paddingHorizontal: 10 }]} wrap={false}>
          <Text style={[s.bold, { fontSize: 11 }]}>{closing > 0 ? 'Balance to receive' : closing < 0 ? 'Balance payable' : 'Account settled'}</Text>
          <Text style={[s.bold, { fontSize: 13 }]}>{formatINR(Math.abs(closing))}</Text>
        </View>
        <View style={{ marginTop: 8, color: C.red }} wrap={false}>
          <Text style={[s.semi, { fontSize: 9.6 }]}>Dr: amount due from the party. Cr: amount due to the party. Please report any difference within 7 days.</Text>
          <Text style={{ fontFamily: 'NotoGujarati', fontWeight: 600, fontSize: 9.6, marginTop: 3 }}>{GU_NOTE}</Text>
        </View>

        </View>
        <Footer left={`Statement for ${party.name}    This is a computer-generated statement.`} />
      </Page>
    </Document>
  );
}
