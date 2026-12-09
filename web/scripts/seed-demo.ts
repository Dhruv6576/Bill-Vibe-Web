// Demo data for the TEST account only. Prints SQL; run it with:
//   npx jiti scripts/seed-demo.ts <owner-user-id> > demo.sql
//   npx supabase db query --linked -f demo.sql
// Uses the app's own tax maths (buildDocPayload), so every total matches what the app would save.
// Wipe all of it before go-live (invoice numbers are used up).
import { randomUUID } from 'node:crypto';
import { buildDocPayload } from '../src/lib/document';

const owner = process.argv[2];
if (!/^[0-9a-f-]{36}$/.test(owner ?? '')) throw new Error('usage: seed-demo.ts <owner-user-id>');

// Small seeded random so the data is the same every run.
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

const q = (v: unknown) => (v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const json = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function gstin(state: string, pan: string) {
  const g = `${state}${pan}1Z`;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const p = CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(p / 36) + (p % 36); }
  return g + CHARS[(36 - (sum % 36)) % 36];
}

const HOME = '24';
type Party = { id: string; name: string; kind: string; state: string; gstin: string | null; phone: string; address: string; opening: number };
const P = (name: string, kind: string, state: string, pan: string | null, phone: string, address: string, opening = 0): Party =>
  ({ id: randomUUID(), name, kind, state, gstin: pan ? gstin(state, pan) : null, phone, address, opening });

const customers = [
  P('Patel Electronics', 'customer', '24', 'AAKFP4821K', '+91 98250 41237', '12, Ghanshyam Complex, Varachha Road, Surat', 1850000),
  P('Shiv Shakti CCTV Solutions', 'customer', '24', 'BHSPS7310M', '+91 97277 18045', 'Shop 4, Rajhans Plaza, Adajan, Surat'),
  P('Ambika Traders', 'customer', '24', 'AAQFA2264D', '+91 99099 52611', '3rd Floor, Shree Ram Market, Ring Road, Surat'),
  P('Om Sai Security Systems', 'customer', '24', 'CJPPS9152L', '+91 90990 33478', '28, Akshar Arcade, Navrangpura, Ahmedabad'),
  P('Jay Ambe LED House', 'customer', '24', 'AFXPJ6634N', '+91 98984 70122', 'Near Sardar Chowk, Rajkot'),
  P('Mahalaxmi Electricals', 'customer', '27', 'AAMFM5518B', '+91 98201 66450', '17, Lamington Road, Grant Road, Mumbai', 2400000),
  P('Balaji Power Systems', 'customer', '27', 'BCVPB3091H', '+91 93222 14087', 'Gala 6, Bhiwandi Industrial Estate, Thane'),
  P('Shree Ganesh Enterprises', 'customer', '08', 'ADKFS8826Q', '+91 94140 52930', 'Chandpole Bazar, Jaipur'),
  P('Kumar Mobile Accessories', 'customer', '24', null, '+91 97140 88213', 'Kapodra, Surat'),
];
const suppliers = [
  P('Navkar Components', 'supplier', '24', 'AAEFN1147C', '+91 98790 22110', 'Electronics Market, Relief Road, Ahmedabad'),
  P('Om Magnetics', 'supplier', '24', 'ABDPO4458R', '+91 99250 81736', 'GIDC Sachin, Surat'),
  P('Precision PCB Works', 'supplier', '27', 'AAJFP7730E', '+91 98192 40571', 'MIDC Bhosari, Pune'),
  P('Shree Plastic Moulders', 'supplier', '24', 'BKWPS6603J', '+91 90167 35529', 'Udhna Udhyog Nagar, Surat'),
];

type Item = { id: string; name: string; kind: 'product' | 'component'; unit: string; hsn: string; gst: number; sale: number; buy: number; low: number; open: number };
const I = (name: string, kind: Item['kind'], unit: string, hsn: string, sale: number, buy: number, low: number, open: number): Item =>
  ({ id: randomUUID(), name, kind, unit, hsn, gst: 18, sale: sale * 100, buy: buy * 100, low, open });

const products = [
  I('SMPS 12V 2A Adapter', 'product', 'pcs', '85044030', 145, 0, 100, 900),
  I('SMPS 12V 5A Metal', 'product', 'pcs', '85044030', 340, 0, 60, 600),
  I('SMPS 12V 10A Metal', 'product', 'pcs', '85044030', 560, 0, 40, 400),
  I('SMPS 12V 20A Metal', 'product', 'pcs', '85044030', 890, 0, 20, 300),
  I('SMPS 24V 5A Metal', 'product', 'pcs', '85044030', 610, 0, 30, 240),
  I('CCTV Power Supply 12V 10A 8 Channel', 'product', 'pcs', '85044030', 720, 0, 30, 320),
  I('LED Driver 36W', 'product', 'pcs', '85044090', 165, 0, 150, 1400),
  I('SMPS 5V 2A Adapter', 'product', 'pcs', '85044030', 120, 0, 100, 700),
];
const components = [
  I('Ferrite Transformer EE25', 'component', 'pcs', '85043100', 0, 28, 500, 1800),
  I('MOSFET 7N65', 'component', 'pcs', '85412900', 0, 9, 1000, 4000),
  I('PWM IC UC3842', 'component', 'pcs', '85423900', 0, 11, 800, 3000),
  I('Capacitor 1000uF 25V', 'component', 'pcs', '85322200', 0, 4, 2000, 8000),
  I('PCB SMPS 12V 5A', 'component', 'pcs', '85340000', 0, 22, 400, 1500),
  I('Metal Cabinet 12V 10A', 'component', 'pcs', '73269099', 0, 48, 200, 500),
  I('Power Cord 3 Pin', 'component', 'pcs', '85444299', 0, 26, 500, 1200),
];
const items = [...products, ...components];

// Dates: 1 Jun 2026 to 2 Dec 2026.
const day = (iso: string, add: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + add * 864e5).toISOString().slice(0, 10);
const START = '2026-06-01';
const TODAY = '2026-12-02';
const span = (Date.parse(TODAY) - Date.parse(START)) / 864e5;

const out: string[] = [];
out.push('begin;');
out.push(`select set_config('request.jwt.claims', ${q(JSON.stringify({ sub: owner, role: 'authenticated' }))}, true);`);

for (const p of [...customers, ...suppliers]) {
  out.push(`insert into party (id, name, kind, gstin, state_code, phone, address, opening_balance_paise) values (${[p.id, p.name, p.kind, p.gstin, p.state, p.phone, p.address, p.opening].map(q).join(', ')});`);
}
for (const it of items) {
  out.push(`insert into item (id, name, kind, unit, hsn, gst_rate, sale_rate_paise, purchase_rate_paise, low_stock_qty) values (${[it.id, it.name, it.kind, it.unit, it.hsn, it.gst, it.sale, it.buy, it.low].map(q).join(', ')});`);
  out.push(`insert into stock_movement (item_id, date, qty, kind, source_kind) values (${q(it.id)}, ${q(START)}, ${it.open}, 'opening', 'manual');`);
}

// Purchases of components, about two a month.
const purchases: { date: string; party: Party; lines: { it: Item; qty: number }[] }[] = [];
for (let d = 3; d < span; d += int(10, 18)) {
  const sup = pick(suppliers);
  const lines = Array.from({ length: int(1, 3) }, () => ({ it: pick(components), qty: int(2, 12) * 100 }))
    .filter((l, i, a) => a.findIndex((x) => x.it.id === l.it.id) === i);
  purchases.push({ date: day(START, d), party: sup, lines });
}
for (const pu of purchases) {
  const id = randomUUID();
  const { header, lines } = buildDocPayload({
    id, shop_id: 1, show_amounts: true, show_bank: true, parcels: null, arrivals: [], due_date: null, seq: null, date: pu.date, party_id: pu.party.id, place_of_supply: pu.party.state, freight: 0, packing: 0, bill_discount: 0,
    notes: null, supplier_bill_no: `${pu.party.name.split(' ')[0].toUpperCase().slice(0, 3)}-${int(100, 999)}`,
    lines: pu.lines.map((l) => ({ item_id: l.it.id, description: l.it.name, hsn: l.it.hsn, qty: l.qty, unit: l.it.unit, rate: l.it.buy, discount_pct: 0, gst_rate: 18 as const })),
  }, HOME);
  out.push(`select save_purchase(${q(id)}, ${json(header)}, ${json(lines)});`);
  if (pu.date < day(TODAY, -20)) {
    out.push(`insert into payment (party_id, date, direction, mode, amount_paise, reference, purchase_id) values (${[pu.party.id, day(pu.date, int(5, 15)), 'out', 'bank', header.total_paise, 'NEFT', id].map(q).join(', ')});`);
  }
}

// Sales: 2 to 3 invoices a week, more in Sep to Nov (festive season).
const sales: { date: string; party: Party; lines: { it: Item; qty: number; disc: number }[]; freight: number }[] = [];
for (let d = 1; d <= span; d += int(2, 4)) {
  const date = day(START, d);
  const party = rnd() < 0.3 ? customers[0] : pick(customers);
  const big = ['27', '08'].includes(party.state) || party === customers[0];
  const n = int(1, big ? 4 : 3);
  const used = new Set<string>();
  const lines = [] as { it: Item; qty: number; disc: number }[];
  for (let k = 0; k < n; k++) {
    const it = pick(products);
    if (used.has(it.id)) continue;
    used.add(it.id);
    lines.push({ it, qty: int(big ? 4 : 1, big ? 20 : 8) * (it.sale < 200 ? 10 : 2), disc: rnd() < 0.25 ? pick([2, 3, 5]) : 0 });
  }
  sales.push({ date, party, lines, freight: party.state !== HOME ? int(3, 8) * 10000 : 0 });
}
const invoiceIds: { id: string; date: string; party: Party; total: number }[] = [];
for (const s of sales) {
  const id = randomUUID();
  const { header, lines } = buildDocPayload({
    id, shop_id: 1, show_amounts: true, show_bank: true, parcels: null, arrivals: [], due_date: null, seq: null, date: s.date, party_id: s.party.id, place_of_supply: s.party.state, freight: s.freight, packing: 0, bill_discount: 0,
    notes: s.freight ? 'Dispatched by transport. Freight charged as per actual.' : null, supplier_bill_no: null,
    lines: s.lines.map((l) => ({ item_id: l.it.id, description: l.it.name, hsn: l.it.hsn, qty: l.qty, unit: l.it.unit, rate: l.it.sale, discount_pct: l.disc, gst_rate: 18 as const })),
  }, HOME);
  out.push(`select save_invoice(${q(id)}, ${json(header)}, ${json(lines)});`);
  invoiceIds.push({ id, date: s.date, party: s.party, total: header.total_paise });
}
// One cancelled invoice to show that state.
const cancelled = invoiceIds[Math.floor(invoiceIds.length / 2)];
out.push(`select cancel_invoice(${q(cancelled.id)});`);

// Payments: older invoices mostly paid, recent ones open, some part-paid.
for (const inv of invoiceIds) {
  if (inv === cancelled) continue;
  const age = (Date.parse(TODAY) - Date.parse(inv.date)) / 864e5;
  const r = rnd();
  let amount = 0;
  if (age > 45) amount = r < 0.85 ? inv.total : Math.round(inv.total * 0.5 / 10000) * 10000;
  else if (age > 15) amount = r < 0.45 ? inv.total : r < 0.7 ? Math.round(inv.total * 0.4 / 10000) * 10000 : 0;
  if (amount <= 0) continue;
  const mode = pick(['bank', 'bank', 'upi', 'cheque', 'cash']);
  const ref = mode === 'cheque' ? `Chq ${int(100000, 999999)}` : mode === 'upi' ? `UPI ${int(1e9, 9e9)}` : mode === 'bank' ? 'NEFT' : null;
  out.push(`insert into payment (party_id, date, direction, mode, amount_paise, reference, invoice_id) values (${[inv.party.id, day(inv.date, int(7, Math.min(40, Math.max(8, age - 1)))), 'in', mode, amount, ref, inv.id].map(q).join(', ')});`);
}
// Opening balances cleared.
out.push(`insert into payment (party_id, date, direction, mode, amount_paise, reference) values (${[customers[0].id, '2026-06-20', 'in', 'bank', 1850000, 'Old balance'].map(q).join(', ')});`);

// Expenses every month.
for (let m = 6; m <= 11; m++) {
  const mm = String(m).padStart(2, '0');
  const e = (d: number, cat: string, amt: number, mode: string, note: string | null) =>
    out.push(`insert into expense (date, category, amount_paise, mode, note) values (${[`2026-${mm}-${String(d).padStart(2, '0')}`, cat, amt * 100, mode, note].map(q).join(', ')});`);
  e(1, 'Rent', 25000, 'bank', 'Factory rent');
  e(5, 'Salary', int(118, 135) * 1000, 'bank', 'Staff salary, 6 workers');
  e(10, 'Electricity', int(68, 96) * 100, 'upi', 'DGVCL bill');
  e(int(12, 25), 'Transport', int(18, 42) * 100, 'cash', 'Courier and transport');
  e(int(14, 28), 'Tea and office', int(9, 16) * 100, 'cash', null);
}
out.push(`insert into expense (date, category, amount_paise, mode, note) values ('2026-12-01', 'Rent', 2500000, 'bank', 'Factory rent');`);

// Made and used stock for one batch, to show the factory side.
const made = products[1];
out.push(`insert into stock_movement (item_id, date, qty, kind, source_kind, reason) values (${q(made.id)}, '2026-10-05', 200, 'made', 'manual', 'Batch of 200 for Diwali orders');`);
for (const c of [components[0], components[1], components[2], components[4]]) {
  out.push(`insert into stock_movement (item_id, date, qty, kind, source_kind, reason) values (${q(c.id)}, '2026-10-05', -200, 'used', 'manual', 'Used for 200 SMPS 12V 5A');`);
}

for (const p of products) {
  const sold = sales.filter((s) => s.date && s).flatMap((s) => s.lines).filter((l) => l.it.id === p.id).reduce((t, l) => t + l.qty, 0);
  console.error(`${p.name}: opening ${p.open}, sold ${sold}, left ${p.open - sold + (p === made ? 200 : 0)}`);
}
console.error(`${invoiceIds.length} invoices, ${purchases.length} purchases`);
out.push('commit;');
console.log(out.join('\n'));
