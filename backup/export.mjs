// Nightly readable backup: one Excel file with everything in the real books, in plain words.
// Usage: DATABASE_URL=... node export.mjs <output-folder>
// Amounts are in rupees. Test books (dummy data) are left out.
import ExcelJS from 'exceljs';
import pg from 'pg';

const out = process.argv[2] ?? '.';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const rs = (p) => (p == null ? null : Number(p) / 100);
const ampm = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const books = await q(`select id, name from book where not is_test order by created_at`);
if (books.length === 0) throw new Error('No real book found');

for (const book of books) {
  const b = [book.id];
  const shops = await q(`select id, name, gstin, phone, address, city, pincode, invoice_prefix, gst_registered, bank_name, account_number, ifsc, upi_id from business_settings where book_id = $1 order by id`, b);
  const shopName = Object.fromEntries(shops.map((s) => [s.id, s.name]));

  const parties = await q(`
    select p.id, p.name, p.kind, p.phone, p.gstin, p.state_code, p.address, p.deleted_at,
      coalesce((select balance_paise from party_shop_balance s where s.party_id = p.id and s.shop_id = 1), 0) as b1,
      coalesce((select balance_paise from party_shop_balance s where s.party_id = p.id and s.shop_id = 2), 0) as b2
    from party p where p.book_id = $1 order by p.name`, b);
  const invoices = await q(`
    select i.shop_id, i.doc_no, i.date, p.name as party, i.taxable_paise, i.cgst_paise, i.sgst_paise, i.igst_paise, i.round_off_paise, i.total_paise,
      i.status, i.show_amounts, i.notes, i.created_at
    from invoice i join party p on p.id = i.party_id where i.book_id = $1 order by i.date, i.doc_no`, b);
  const invoiceLines = await q(`
    select i.doc_no, i.date, p.name as party, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
      l.taxable_paise + l.cgst_paise + l.sgst_paise + l.igst_paise as amount_paise, i.status
    from invoice_line l join invoice i on i.id = l.invoice_id join party p on p.id = i.party_id
    where l.book_id = $1 order by i.date, i.doc_no, l.position`, b);
  const payments = await q(`
    select m.date, m.shop_id, p.name as party, m.direction, m.mode, m.amount_paise, m.reference, m.note, m.deleted_at, m.created_at
    from payment m join party p on p.id = m.party_id where m.book_id = $1 order by m.date, m.created_at`, b);
  const purchases = await q(`
    select u.date, u.shop_id, p.name as supplier, u.supplier_bill_no, u.taxable_paise, u.cgst_paise + u.sgst_paise + u.igst_paise as gst_paise, u.total_paise, u.deleted_at
    from purchase u join party p on p.id = u.party_id where u.book_id = $1 order by u.date`, b);
  const purchaseLines = await q(`
    select u.date, p.name as supplier, u.supplier_bill_no, l.description, l.qty, l.unit, l.rate_paise, l.gst_rate,
      l.taxable_paise + l.cgst_paise + l.sgst_paise + l.igst_paise as amount_paise
    from purchase_line l join purchase u on u.id = l.purchase_id join party p on p.id = u.party_id
    where l.book_id = $1 order by u.date, l.position`, b);
  const expenses = await q(`select date, shop_id, category, amount_paise, mode, note, deleted_at from expense where book_id = $1 order by date`, b);
  const cashSales = await q(`select c.date, c.shop_id, c.amount_paise, c.mode, c.note, c.qty, i.name as item, c.deleted_at from cash_sale c left join item i on i.id = c.item_id where c.book_id = $1 order by c.date`, b);
  const items = await q(`
    select i.name, i.kind, i.unit, i.hsn, i.gst_rate, i.sale_rate_paise, i.purchase_rate_paise, coalesce(s.qty, 0) as stock, i.deleted_at
    from item i left join item_stock s on s.item_id = i.id where i.book_id = $1 order by i.name`, b);
  const stock = await q(`
    select m.date, i.name as item, m.kind, m.qty, m.reason, m.voided
    from stock_movement m join item i on i.id = m.item_id where m.book_id = $1 order by m.date, m.created_at`, b);
  const workers = await q(`select name, phone, monthly_salary_paise, start_time, end_time, weekly_off, joined_on, left_on, note, deleted_at from worker where book_id = $1 order by name`, b);
  const workerDays = await q(`select w.name, d.date, d.kind, d.hours, d.note from worker_day d join worker w on w.id = d.worker_id where d.book_id = $1 order by d.date, w.name`, b);
  const workerPays = await q(`select w.name, p.date, p.month, p.kind, p.amount_paise, p.mode, p.note, p.shop_id, p.deleted_at from worker_payment p join worker w on w.id = p.worker_id where p.book_id = $1 order by p.date`, b);

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const owe = (v) => (v > 0 ? 'They owe us' : v < 0 ? 'We owe them' : 'Settled');
  const totalReceive = parties.reduce((t, p) => t + Math.max(0, Number(p.b1)) + Math.max(0, Number(p.b2)), 0);
  const totalPay = parties.reduce((t, p) => t + Math.max(0, -Number(p.b1)) + Math.max(0, -Number(p.b2)), 0);

  const sheets = [
    ['Summary', [
      { What: 'Backup date', Value: today },
      { What: 'Books', Value: book.name },
      ...shops.map((s) => ({ What: `Shop ${s.id}`, Value: `${s.name}${s.gstin ? ` (GSTIN ${s.gstin})` : ' (no GSTIN)'}` })),
      { What: 'Parties', Value: parties.length },
      { What: 'Invoices', Value: invoices.length },
      { What: 'Payments', Value: payments.length },
      { What: 'Purchases', Value: purchases.length },
      { What: 'Expenses', Value: expenses.length },
      { What: 'Cash sales', Value: cashSales.length },
      { What: 'Items', Value: items.length },
      { What: 'Workers', Value: workers.length },
      { What: 'Total to receive (₹)', Value: rs(totalReceive) },
      { What: 'Total to pay (₹)', Value: rs(totalPay) },
    ]],
    ['Parties', parties.map((p) => ({
      Name: p.name, Type: p.kind, Phone: p.phone, GSTIN: p.gstin, State: p.state_code, Address: p.address,
      [`Balance ${shopName[1] ?? 'Shop 1'} (₹)`]: rs(p.b1), [`Balance ${shopName[2] ?? 'Shop 2'} (₹)`]: rs(p.b2),
      'Total balance (₹)': rs(Number(p.b1) + Number(p.b2)), Meaning: owe(Number(p.b1) + Number(p.b2)), Deleted: p.deleted_at ? 'Yes' : '',
    }))],
    ['Invoices', invoices.map((i) => ({
      Shop: shopName[i.shop_id], 'Invoice no': i.doc_no, Date: i.date, Party: i.party, 'Taxable (₹)': rs(i.taxable_paise),
      'CGST (₹)': rs(i.cgst_paise), 'SGST (₹)': rs(i.sgst_paise), 'IGST (₹)': rs(i.igst_paise), 'Round off (₹)': rs(i.round_off_paise),
      'Total (₹)': rs(i.total_paise), Status: i.status === 'cancelled' ? 'CANCELLED' : 'Active', 'Prices printed': i.show_amounts ? 'Yes' : 'No', Notes: i.notes,
    }))],
    ['Invoice items', invoiceLines.map((l) => ({
      'Invoice no': l.doc_no, Date: l.date, Party: l.party, Item: l.description, HSN: l.hsn, Qty: Number(l.qty), Unit: l.unit,
      'Rate (₹)': rs(l.rate_paise), 'Disc %': Number(l.discount_pct), 'GST %': l.gst_rate, 'Amount with GST (₹)': rs(l.amount_paise),
      Status: l.status === 'cancelled' ? 'CANCELLED' : '',
    }))],
    ['Payments', payments.map((m) => ({
      Date: m.date, Shop: shopName[m.shop_id], Party: m.party, Type: m.direction === 'in' ? 'Money received' : 'Money paid',
      Mode: m.mode, 'Amount (₹)': rs(m.amount_paise), Reference: m.reference, Note: m.note, Deleted: m.deleted_at ? 'Yes' : '',
    }))],
    ['Purchases', purchases.map((u) => ({
      Date: u.date, Shop: shopName[u.shop_id], Supplier: u.supplier, 'Bill no': u.supplier_bill_no, 'Taxable (₹)': rs(u.taxable_paise),
      'GST (₹)': rs(u.gst_paise), 'Total (₹)': rs(u.total_paise), Deleted: u.deleted_at ? 'Yes' : '',
    }))],
    ['Purchase items', purchaseLines.map((l) => ({
      Date: l.date, Supplier: l.supplier, 'Bill no': l.supplier_bill_no, Item: l.description, Qty: Number(l.qty), Unit: l.unit,
      'Rate (₹)': rs(l.rate_paise), 'GST %': l.gst_rate, 'Amount with GST (₹)': rs(l.amount_paise),
    }))],
    ['Expenses', expenses.map((e) => ({
      Date: e.date, Shop: shopName[e.shop_id], Category: e.category, 'Amount (₹)': rs(e.amount_paise), Mode: e.mode, Note: e.note, Deleted: e.deleted_at ? 'Yes' : '',
    }))],
    ['Cash sales', cashSales.map((c) => ({
      Date: c.date, Shop: shopName[c.shop_id], Item: c.item, Qty: c.qty === null ? '' : Number(c.qty), 'Amount (₹)': rs(c.amount_paise), Mode: c.mode, Note: c.note, Deleted: c.deleted_at ? 'Yes' : '',
    }))],
    ['Items and stock', items.map((i) => ({
      Item: i.name, Type: i.kind === 'product' ? 'Product' : 'Component', Unit: i.unit, HSN: i.hsn, 'GST %': i.gst_rate,
      'Stock now': Number(i.stock), 'Sale rate (₹)': rs(i.sale_rate_paise), 'Purchase rate (₹)': rs(i.purchase_rate_paise), Deleted: i.deleted_at ? 'Yes' : '',
    }))],
    ['Stock movements', stock.map((m) => ({ Date: m.date, Item: m.item, Type: m.kind, Qty: Number(m.qty), Reason: m.reason, Cancelled: m.voided ? 'Yes' : '' }))],
    ['Workers', workers.map((w) => ({
      Name: w.name, Phone: w.phone, 'Monthly salary (₹)': rs(w.monthly_salary_paise), Entry: ampm(w.start_time), Exit: ampm(w.end_time),
      'Weekly off': w.weekly_off == null ? 'None' : DAYS[w.weekly_off], Joined: w.joined_on, Left: w.left_on, Note: w.note, Deleted: w.deleted_at ? 'Yes' : '',
    }))],
    ['Attendance changes', workerDays.map((d) => ({ Worker: d.name, Date: d.date, What: d.kind, Hours: d.hours == null ? null : Number(d.hours), Note: d.note }))],
    ['Worker payments', workerPays.map((p) => ({
      Worker: p.name, Shop: shopName[p.shop_id], Date: p.date, 'Salary month': p.month, Type: p.kind === 'advance' ? 'Advance (upaad)' : 'Salary', 'Amount (₹)': rs(p.amount_paise),
      Mode: p.mode, Note: p.note, Deleted: p.deleted_at ? 'Yes' : '',
    }))],
    ['Shops', shops.map((s) => ({
      Shop: s.id, Name: s.name, GSTIN: s.gstin, Phone: s.phone, Address: [s.address, s.city, s.pincode].filter(Boolean).join(', '),
      'Invoice prefix': s.invoice_prefix, GST: s.gst_registered ? 'Yes' : 'No', Bank: s.bank_name, 'Account no': s.account_number, IFSC: s.ifsc, UPI: s.upi_id,
    }))],
  ];

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Munim backup';
  for (const [name, rows] of sheets) {
    const ws = wb.addWorksheet(name);
    if (rows.length === 0) { ws.addRow(['Nothing here yet']); continue; }
    const keys = Object.keys(rows[0]);
    ws.columns = keys.map((k) => ({ header: k, key: k, width: Math.max(12, Math.min(36, k.length + 4)) }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    rows.forEach((r) => ws.addRow(r));
  }
  const file = `${out}/Munim-backup-${today}${books.length > 1 ? `-${book.name.replace(/[^\w-]+/g, '_')}` : ''}.xlsx`;
  await wb.xlsx.writeFile(file);
  console.log('wrote', file, `${invoices.length} invoices, ${parties.length} parties`);
}
await db.end();
