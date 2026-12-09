/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> is not an HTML image and has no alt prop */
import path from 'node:path';
import { Font, Image, StyleSheet, Text, View } from '@react-pdf/renderer';
import { stateName } from '@/lib/states';
import type { Business } from '@/lib/types';

// IBM Plex Sans (has the ₹ glyph). Files ship with the app: see outputFileTracingIncludes in next.config.ts.
const dir = path.join(process.cwd(), 'src/pdf/fonts');
Font.register({
  family: 'Plex',
  fonts: [
    { src: path.join(dir, 'IBMPlexSans-Regular.ttf') },
    { src: path.join(dir, 'IBMPlexSans-Italic.ttf'), fontStyle: 'italic' },
    { src: path.join(dir, 'IBMPlexSans-SemiBold.ttf'), fontWeight: 600 },
    { src: path.join(dir, 'IBMPlexSans-Bold.ttf'), fontWeight: 700 },
  ],
});
// Gujarati lines (statement note). Noto Sans Gujarati, SIL Open Font License.
Font.register({
  family: 'NotoGujarati',
  fonts: [
    { src: path.join(dir, 'NotoSansGujarati-Regular.ttf') },
    { src: path.join(dir, 'NotoSansGujarati-SemiBold.ttf'), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((word) => [word]); // never split words across lines

/** Print colours, taken from the business card: charcoal, gold and red. */
export const C = { ink: '#1f1b16', gold: '#b8862b', red: '#a8322a', goldSoft: '#f7efdf', line: '#d9d2c5', muted: '#6b645a' };

export const base = StyleSheet.create({
  page: { paddingTop: 30, paddingHorizontal: 32, paddingBottom: 46, fontSize: 8.6, fontFamily: 'Plex', color: C.ink },
  // No lineHeight on Page: react-pdf then drops the page-number text. Default spacing is used.
  body: {},
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  semi: { fontWeight: 600 },
  bold: { fontWeight: 700 },
  muted: { color: C.muted },
  label: { fontSize: 7.4, color: C.muted, marginBottom: 1.5 },
  th: { flexDirection: 'row', backgroundColor: C.goldSoft, borderTopWidth: 0.9, borderBottomWidth: 0.9, borderColor: C.ink, paddingVertical: 4, fontWeight: 600 },
  td: { flexDirection: 'row', borderBottomWidth: 0.4, borderColor: C.line, paddingVertical: 4 },
  watermark: { position: 'absolute', top: 340, left: 70, fontSize: 70, fontWeight: 700, color: C.red, opacity: 0.16, transform: 'rotate(-30deg)' },
  footer: { position: 'absolute', bottom: 20, left: 32, right: 32, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: C.muted },
});

/** Business letterhead with the document title on the right, then the gold and red rule from the card. */
export function Letterhead({ b, logo, title, note }: { b: Business; logo?: string; title: string; note?: string }) {
  const place = [b.city, b.pincode && `- ${b.pincode}`].filter(Boolean).join(' ');
  const gst = b.gst_registered !== false; // H&D (no GST): no address, contact name, phone or email on paper
  return (
    <View>
      <View style={[base.row, { gap: 12, alignItems: 'flex-start' }]}>
        {logo && <Image src={logo} style={{ maxWidth: 110, maxHeight: 58, objectFit: 'contain' }} />}
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.1 }}>{b.name}</Text>
          {b.tagline && <Text style={{ fontSize: 9.5, fontStyle: 'italic', color: C.gold, marginTop: 2 }}>{b.tagline}</Text>}
          {gst && <Text style={[base.muted, { marginTop: 4 }]}>{b.address}</Text>}
          {gst && <Text style={base.muted}>{[place, `${stateName(b.state_code)} (${b.state_code})`].filter(Boolean).join(', ')}</Text>}
        </View>
        <View style={{ width: 205, alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 15, fontWeight: 700, letterSpacing: 1.2, lineHeight: 1.2 }}>{title}</Text>
          {note && <Text style={[base.label, { marginTop: 2 }]}>{note}</Text>}
          <View style={{ alignSelf: 'stretch', marginTop: 6, borderLeftWidth: 2.5, borderColor: C.gold, paddingLeft: 10 }}>
            {(gst ? [['GSTIN', b.gstin], ['PAN', b.pan], ['Contact', b.contact_person], ['Phone', b.phone], ['Email', b.email]] : [['PAN', b.pan]])
              .filter(([, v]) => v)
              .map(([k, v]) => <Field key={k} label={k!} value={v!} strong={k === 'GSTIN'} />)}
          </View>
        </View>
      </View>
      <View style={{ marginTop: 9, height: 2.6, backgroundColor: C.gold }} />
      <View style={{ marginTop: 1.6, height: 1, backgroundColor: C.red }} />
    </View>
  );
}

/** Small "label / value" pair used in the document details block. */
export function Field({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View style={[base.between, { paddingVertical: 1.5 }]}>
      <Text style={color ? [base.semi, { color }] : base.muted}>{label}</Text>
      <Text style={[strong ? base.bold : base.semi, color ? { color } : {}]}>{value}</Text>
    </View>
  );
}

/** Footer on every page. */
export function Footer({ left }: { left: string }) {
  return (
    <View style={base.footer} fixed>
      <Text>{left}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

/** "2026-11-30" -> "30 Nov 2026" */
export const pdfDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
