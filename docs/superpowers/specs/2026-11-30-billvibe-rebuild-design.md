# BillVibe Rebuild — Design

Date: 2026-11-30
Status: Draft, awaiting owner approval

## 1. Intent and why

The business designs and manufactures electronics: SMPS and similar products
built in-house from components (PCBs, resistors, ICs, transformers, ...). The
products are sold wholesale. The new financial year starts at Diwali, and the
business is resuming its software project.

The owner (the user's father) runs everything on paper today. He tried Vyapar
and Excel. The software must replace the paper bill book and paper registers.

The previous app (Vite + React, built with Gemini, ~15k lines) has three fatal
problems:

1. Data lived in browser `localStorage` first. Supabase was a background copy
   whose failures only went to `console.warn`. Clearing the browser or
   changing device lost data.
2. Purchases, quotations, returns, BOM, production runs and stock movements
   never reached Supabase at all.
3. It was modelled on a mobile-phone retail shop (demo data, categories,
   placeholders).

**The single most important requirement: data is always safe and never lost.**

## 2. Users

- Exactly one user: the owner. No staff logins, no roles, no multi-business.
- Uses a browser on both mobile and PC. The layout must work well on both.
- Not a technical user. Large text, few clicks, plain words.

## 3. Goals

1. **Invoices (main job).** Fast GST tax invoice creation. A4 PDF, shared on
   WhatsApp. Includes HSN, CGST/SGST or IGST, amount in words, bank details,
   UPI QR, signature.
2. **Purchases (arrivals).** Record what arrived, from which supplier, on
   what date, how many pieces, at what rate.
3. **Stock register.** One page per item (component or finished product).
   Date-wise list of every in/out movement with running balance, like the
   paper register. Low-stock warning.
4. **Money.** Party ledger (who owes us, whom we owe), payments in/out (cash,
   bank, UPI, cheque), party statement PDF.
5. **Expenses** with categories.
6. **CA reports.** Monthly Excel export: sales register, purchase register,
   GST summary (GSTR-1 and GSTR-3B figures, HSN summary).
7. **Data safety layers** (see section 6).

## 4. Non-goals

- **BOM / recipes.** The components change from build to build, so a fixed
  recipe does not fit. Dropped.
- Staff, roles, multi-business switcher, marketing landing page.
- Offline mode. The app is online-only with clear save errors.
- Quotations, sales returns and credit notes are dropped for v1. They can be
  added later if the owner asks.
- E-invoice (IRN) and e-way bill API integration. Out of scope for v1.
- Thermal printing.

## 5. Anti-goals (failure even if it "works")

- Any path where a save silently fails or the user believes data is saved
  when it is not.
- Any hard delete of business records.
- A half-saved invoice (invoice saved but stock or ledger not updated, or the
  reverse).
- A screen the owner finds too complex to use on his phone.

## 6. Data safety design

1. **Single source of truth.** Supabase Postgres only. No localStorage copy
   of business data. The only local storage allowed is UI preference (theme,
   last tab) and an unsent invoice form draft.
2. **Atomic writes.** Creating or editing an invoice, purchase or payment runs
   one Postgres function (RPC) in one transaction. The function writes the
   document, its lines, the stock movements and the ledger effect together.
   Either all of it commits or none of it does.
3. **Visible save state.** Every save shows "Saving…", then "Saved" or a red
   "Not saved — Retry" message that keeps the form contents. Never only
   `console.warn`.
4. **Idempotent create.** Each new document carries a client-generated UUID.
   A retry after a network timeout cannot create a duplicate.
5. **No hard deletes.** Business tables have a `deleted_at` column. "Delete"
   sets it. Invoices are "cancelled" (number kept, stock and ledger reversed)
   as GST requires, never deleted. A "Recycle bin" screen allows restore.
6. **Audit log.** A Postgres trigger on every business table writes old and
   new row JSON, the action and a timestamp to `audit_log`. The app cannot
   skip it.
7. **Nightly backup.** A scheduled GitHub Action runs `pg_dump` against the
   Supabase database every night. It stores the dump, encrypted, in a private
   GitHub repo and keeps 30 days. A restore runbook is in the repo, and a
   restore is tested once before go-live.
8. **Manual export.** A Settings button downloads all data as an Excel/JSON
   file at any time.
9. **Database constraints.** Foreign keys, `NOT NULL`, `CHECK` (quantity > 0,
   amounts ≥ 0), and a unique invoice number per financial year. Bad data is
   rejected at the database, not only in the UI.
10. **Row Level Security** on every table. Only the authenticated owner can
    read or write.

## 7. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Next.js + Supabase, online-only** | Needs internet to save. Simplest correct model: one copy of data, atomic DB transactions. | **Chosen by owner.** |
| B. Keep old Vite app, fix data layer only | Faster start. Keeps ~15k lines of mobile-shop logic and patches. User asked for fresh code. | Rejected |
| C. Offline-first with sync | Bills save offline. Two-copy sync caused the old app's data loss and adds conflict complexity. | Rejected |

Hosting: Supabase free plan plus our own nightly backups. Supabase Pro
(~₹2,100/month, daily backups and point-in-time restore) is an optional
later upgrade.

## 8. Decided parts of the how

- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Supabase
  (Postgres, Auth, Storage), deployed on Vercel.
- **Fresh codebase.** The old code is reference only. The old repo stays as
  history. The new app lives in a new folder or branch (builder's call).
- **Fresh Supabase project.** There is no real data to migrate: the owner
  used paper.
- **Auth:** single owner account, email + password. Sign-ups are disabled in
  Supabase after the owner account exists.
- **Storage:** Supabase Storage for logo and signature images.

## 9. Domain model (v1)

- **business_settings** (single row): name, address, GSTIN, state code, PAN,
  phone, email, bank details, UPI ID, logo, signature, invoice prefix, terms.
- **party**: name, type (customer / supplier / both), GSTIN, state code,
  phone, address, opening balance (receivable or payable).
- **item**: name, kind (component / finished product), unit (pcs, kg, m, ...),
  HSN, GST rate, sale rate, purchase rate, opening stock, low-stock level.
- **stock_movement**: item, date, quantity (+ in / − out), type (purchase,
  sale, made, used, adjustment, opening, cancellation reversal), reference to
  the source document. Item stock is the sum of movements, never a stored
  counter that can drift.
- **invoice** + **invoice_line**: number, date, party, place of supply,
  lines (item, qty, rate, discount, GST rate, taxable value, CGST, SGST,
  IGST), round-off, total, status (active / cancelled).
- **purchase** + **purchase_line**: supplier, supplier bill number, date,
  lines, tax, total.
- **payment**: party, date, direction (in / out), mode (cash, bank, UPI,
  cheque), amount, reference, optional link to an invoice or purchase.
- **expense**: date, category, amount, mode, note.
- **audit_log**: table, row id, action, old JSON, new JSON, timestamp.

**Party balance** = opening balance + invoices − payments in − purchases +
payments out. It is computed from records (a view), not stored.

**Money** is stored as integer paise (`bigint`). Quantities are stored as
`numeric(12,3)`.

**Stock movements without an invoice or purchase:** a quick "Made" entry
(finished product +qty) and a "Used" entry (component −qty), both optional.
Also a manual "Adjustment" entry with a required reason.

**Negative stock:** allowed with a visible warning, so a bill is never
blocked. The owner may make goods before entering the purchase.

## 10. Screens (v1)

1. Login
2. Home: today's sales, money to receive, money to pay, low-stock items,
   quick buttons (New Invoice, New Purchase, Receive Payment)
3. Invoices: list, create/edit, view, PDF/share, cancel
4. Purchases: list, create/edit, view
5. Items and Stock: item list with current stock; item page with movement
   register; Made / Used / Adjust entry
6. Parties: list with balances; party page with ledger and statement PDF
7. Payments: list, receive / pay
8. Expenses
9. Reports: sales, purchase, GST summary, stock summary, Excel export for CA
10. Settings: business details, invoice settings, backup/export, recycle bin

## 11. Reuse from old app (logic only, rewritten and tested)

- GST engine (state codes, intra/inter-state split, rounding):
  `src/utils/gstEngine.ts`
- Amount in words (Indian numbering): `src/utils/numberToWords.ts`
- UPI QR string: `src/utils/upiHelper.ts`
- Invoice A4 layout ideas: `src/features/templates/ModernTemplate.tsx`

## 12. Decisions after builder review

Answered by the owner:

- **GST: regular taxpayer.** The document heading is "Tax Invoice", with
  CGST+SGST shown for intra-state sales and IGST for inter-state sales. Input
  tax credit is tracked on purchases.
- **Buyers: mostly GST dealers, some without GSTIN.** Party GSTIN is
  optional. GSTR-1 export splits sales into B2B (with GSTIN) and B2CS/B2CL
  (without GSTIN, by place of supply and the invoice value limit). No exports
  or SEZ sales in v1.
- **Extra charges: freight, packing, bill discount.** All three appear on
  the invoice (and on purchases, since suppliers charge them too).
- **Start data: opening stock and opening dues.** On go-live day the owner
  enters the current stock count per item and the opening balance per party.
  Every later entry comes from the app. No backdated re-entry of old bills.

Calls made by the designer (CA can override the tax ones):

- **Freight and packing are taxable.** They are part of the value of supply.
  They are taxed at the highest GST rate among the invoice lines and split
  CGST/SGST or IGST like the lines.
- **Bill discount is applied before tax.** It reduces taxable value,
  spread across the lines in proportion to line value.
- **Purchases capture tax per line**: GST rate, CGST/SGST/IGST, and an "ITC
  eligible" flag (default yes). GSTR-3B export shows output tax minus
  eligible ITC.
- **Editing an issued invoice is allowed in place**, because there is one
  user and the audit log keeps the trail. The edit RPC reverses the old stock
  movements and reposts the new ones in the same transaction. **Cancelled
  invoice numbers are never reused.** Invoice date and number cannot be
  edited after GST filing for that month is marked done (a "month locked"
  flag in Settings).
- **Payments use a running account**, like a paper khata. Party balance is
  the running total. A payment can optionally reference an invoice for the
  owner's note, but there is no allocation table, ageing or per-invoice
  outstanding in v1. Advances are simply a negative balance.
- **Nightly backup** connects through the Supabase session pooler connection
  string (IPv4, port 5432), which `pg_dump` supports on the free plan. The
  dump is encrypted with `age`. The private key is held by the user (Dhruv),
  saved offline, and never stored in the repo. The builder performs and
  documents one full restore into a scratch Supabase project before go-live.
- **Units:** one unit per item, no unit conversion. Negative stock shows a
  warning on the invoice screen but never blocks saving.
- **PDF sharing:** generated on demand. On mobile, the Web Share API shares
  the PDF file directly to WhatsApp. On PC, the PDF downloads. There are no
  public links, so RLS stays owner-only. The old `/pay` public page is
  dropped; the UPI QR is printed on the PDF.

## 13. Left to the builder

- Folder layout, component library, PDF library choice (server-side
  rendering preferred so the PDF is identical on phone and PC).
- Exact visual design within "simple, large text, mobile and PC".
- Test framework; the GST, totals, stock and balance calculations must have
  tests, and the RPC functions must have DB-level tests.
- Invoice number format. Default: `PREFIX/2026-27/0001`, resetting each
  financial year.
- Financial year start. Default: 1 April (GST year). Diwali is only the
  business "new year" for the books.
