# BillVibe Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fresh, single-owner billing app for an electronics manufacturer. It covers invoices, purchases, stock register, party ledger, payments, expenses and CA reports. Supabase is the only data store, and every multi-row write is atomic.

**Architecture:** Next.js App Router app in a new `web/` folder. Pages are server components that read through Supabase with RLS. Writes go through server actions. A server action recomputes all money with one shared TypeScript GST library, then calls one Postgres RPC per document, so a document and its stock movements commit in one transaction. Stock and party balances are SQL views over movements and documents, never stored counters.

**Tech Stack:** Next.js (latest stable, App Router, TypeScript strict), Tailwind CSS v4, `@supabase/ssr` + `@supabase/supabase-js`, Supabase CLI (local Postgres via Docker, pgTAP tests), Zod, Vitest, Playwright, `@react-pdf/renderer`, `qrcode`, `exceljs`, Vercel.

**Spec:** `docs/superpowers/specs/2026-11-30-billvibe-rebuild-design.md`

## Global Constraints

- One user (the owner). No staff, roles, multi-business, quotations, returns, BOM, offline mode, or landing page.
- Supabase Postgres is the only store of business data. `localStorage` is allowed only for UI preferences and an unsent invoice form draft (key `draft:invoice`).
- Money is integer paise (`bigint` in SQL, `number` in TS). Quantities are `numeric(12,3)`. No floats in money math except `qty * rate` followed by an immediate `Math.round`.
- No hard deletes of business rows. Use `deleted_at timestamptz` for soft delete, or `status = 'cancelled'` for invoices.
- Every save shows `Saving…`, then `Saved` or `Not saved — Retry`. The form keeps its values on failure. A save never reports only through `console.*`.
- Every business table has RLS on, with policy `is_owner()`.
- Invoice number format is `{prefix}/{fy}/{seq:4}`, e.g. `BV/2026-27/0001`. The FY starts on 1 April and the sequence resets each FY. Cancelled numbers are never reused.
- No business-specific demo data: no phones, no Samsung. Seed data (local only) uses SMPS-style items: `SMPS 12V 2A`, `PCB SMPS-12-2`, `Resistor 10k 1/4W`.
- UI copy is plain English, with large tap targets (min 44px). It must work at 360px width and on desktop.
- The old app in `src/` is read-only reference until Task 18 removes it.

- Deviation from spec §9, chosen by the plan: cancel and soft-delete do not write "cancellation reversal" movements. They set `stock_movement.voided = true`, and restore clears it. The effect on stock is identical, and restore is exact.

## Review Focus

1. **Network drops mid-save or the user double-taps Save.** No duplicate invoice appears and no number is skipped. Pinned in Task 4 (`save_invoice` same id twice gives one row and one number) and Task 9 (button disabled while saving).
2. **Editing an invoice changes its quantities or items.** Stock reflects only the new lines. Pinned in Task 4 (edit test).
3. **An item is sold before its purchase is entered (negative stock).** The invoice still saves. The UI warns but does not block. Pinned in Task 4 (negative stock test) and Task 9 (warning test).
4. **Buyer has no GSTIN, or a different state.** Tax splits to IGST when the place of supply differs from the business state. GSTR-1 puts the sale in B2CS or B2CL. Pinned in Task 2 (`interState`) and Task 15 (classification tests).
5. **A cancelled or deleted document is restored from the recycle bin.** Stock and balance return exactly. Pinned in Task 4 (cancel and restore round-trip).

---

## File Structure

```
web/
  package.json, next.config.ts, tsconfig.json, vitest.config.ts, playwright.config.ts
  supabase/
    config.toml
    migrations/0001_schema.sql        tables, constraints, RLS, audit, views
    migrations/0002_rpc.sql           save/cancel/void RPCs, numbering, month lock
    seed.sql                          local-only owner + SMPS sample items
    tests/*.test.sql                  pgTAP
  src/
    lib/gst.ts                        money + tax calculation (pure)
    lib/states.ts                     GST state codes (ported)
    lib/words.ts                      amount in words (ported)
    lib/fy.ts                         FY label, invoice number format
    lib/supabase/server.ts, client.ts Supabase clients
    lib/save.ts                       SaveResult type + useSave hook
    lib/schemas.ts                    Zod input schemas
    components/                       SaveStatus, Nav, Money, form controls
    app/login/page.tsx
    app/(app)/layout.tsx              shell + auth guard
    app/(app)/page.tsx                Home
    app/(app)/{items,parties,invoices,purchases,payments,expenses,reports,settings}/...
    app/api/pdf/invoice/[id]/route.ts
    app/api/pdf/statement/[partyId]/route.ts
    app/api/export/[report]/route.ts
    pdf/InvoicePdf.tsx, StatementPdf.tsx
    reports/gstr.ts                   GSTR-1 / 3B / HSN aggregation (pure)
  middleware.ts
  e2e/smoke.spec.ts
.github/workflows/backup.yml
docs/RESTORE.md
```

---

### Task 1: Scaffold `web/` with tooling

**Files:**
- Create: `web/` via `create-next-app`, `web/vitest.config.ts`, `web/supabase/config.toml` via `supabase init`
- Test: `web/src/lib/smoke.test.ts`

**Interfaces:**
- Produces: `npm run dev`, `npm test` (Vitest), `npm run test:db` (`supabase test db`), `npm run e2e` (Playwright), `npm run typecheck`.

- [ ] **Step 1:** Check prerequisites: `node -v` (≥ 20), `docker info` (running), `npx supabase --version`. If Docker is missing, stop and ask the user to install Docker Desktop.
- [ ] **Step 2:** `npx create-next-app@latest web --ts --tailwind --app --src-dir --eslint --no-turbopack --import-alias "@/*"`, then `cd web && npx supabase init`.
- [ ] **Step 3:** Install: `@supabase/ssr @supabase/supabase-js zod @react-pdf/renderer qrcode exceljs`, and dev deps `vitest @playwright/test @types/qrcode`. Add the scripts above. Set `"strict": true` in tsconfig.
- [ ] **Step 4:** Write `smoke.test.ts` with `expect(1 + 1).toBe(2)` and run `npm test`. Expected: 1 passed.
- [ ] **Step 5:** `npx supabase start`. Expected: prints the local API URL and anon key. Put them into `web/.env.local` (gitignored) as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and add `web/.env.example` with placeholders.
- [ ] **Step 6:** Commit `chore(web): scaffold Next.js + Supabase + Vitest`.

### Task 2: Money, GST, FY and words library

**Files:**
- Create: `web/src/lib/gst.ts`, `web/src/lib/states.ts`, `web/src/lib/words.ts`, `web/src/lib/fy.ts`
- Test: `web/src/lib/gst.test.ts`, `web/src/lib/words.test.ts`, `web/src/lib/fy.test.ts`
- Reference: `src/utils/gstEngine.ts`, `src/utils/numberToWords.ts`, `tests/numberToWords.test.ts`

**Interfaces:**
- Produces:
```ts
// gst.ts
export type LineIn = { qty: number; ratePaise: number; discountPct: number; gstRate: 0|5|12|18|28 };
export type DocIn = { lines: LineIn[]; freightPaise: number; packingPaise: number; billDiscountPaise: number; interState: boolean };
export type LineOut = LineIn & { grossPaise: number; billDiscountPaise: number; taxablePaise: number; cgst: number; sgst: number; igst: number };
export type DocOut = { lines: LineOut[]; chargesTaxablePaise: number; chargesRate: number; chargesCgst: number; chargesSgst: number; chargesIgst: number;
  taxablePaise: number; cgst: number; sgst: number; igst: number; roundOffPaise: number; totalPaise: number };
export function calcDocument(d: DocIn): DocOut;
export function rupeesToPaise(s: string): number;      // "1,250.50" -> 125050
export function formatINR(paise: number): string;       // 12345678 -> "₹1,23,456.78"
// states.ts
export const GST_STATES: { code: string; name: string }[];
export function stateFromGstin(gstin: string): string;  // "24AAB..." -> "24", "" if invalid
export function isValidGstin(gstin: string): boolean;   // 15 chars, pattern + checksum
// words.ts
export function amountInWords(paise: number): string;   // Indian system, "Rupees ... and ... Paise Only"
// fy.ts
export function fyLabel(d: Date | string): string;      // "2026-27"
export function formatDocNo(prefix: string, fy: string, seq: number): string;
```

Algorithm (not determined by the signatures):
1. `gross = Math.round(qty * ratePaise)`
2. `afterLine = Math.round(gross * (100 - discountPct) / 100)`
3. Split `billDiscountPaise` across lines in proportion to `afterLine`, using the largest remainder method so the parts sum exactly. Ties go to the earliest line.
4. `taxable = afterLine - share`
5. Intra-state: `cgst = sgst = Math.round(taxable * rate / 200)`. Inter-state: `igst = Math.round(taxable * rate / 100)`.
6. Charges (`freight + packing`) are taxed the same way at `chargesRate` = max line `gstRate` (0 if there are no lines).
7. `total` before rounding = taxable + charges + all tax. Round to the nearest rupee: `roundOff = Math.round(pre / 100) * 100 - pre`.

- [ ] **Step 1: Write failing tests**
```ts
test('intra-state with freight', () => {
  const r = calcDocument({ lines: [{ qty: 10, ratePaise: 25000, discountPct: 0, gstRate: 18 }], freightPaise: 10000, packingPaise: 0, billDiscountPaise: 0, interState: false });
  expect([r.cgst, r.sgst, r.igst]).toEqual([23400, 23400, 0]); // 22500 + 900 each
  expect(r.totalPaise).toBe(306800); expect(r.roundOffPaise).toBe(0);
});
test('inter-state with bill discount split proportionally', () => {
  const r = calcDocument({ lines: [{ qty: 1, ratePaise: 100000, discountPct: 0, gstRate: 18 }, { qty: 1, ratePaise: 50000, discountPct: 0, gstRate: 12 }], freightPaise: 0, packingPaise: 0, billDiscountPaise: 15000, interState: true });
  expect(r.lines.map(l => l.taxablePaise)).toEqual([90000, 45000]);
  expect(r.igst).toBe(21600); expect(r.totalPaise).toBe(156600);
});
test('largest remainder, ties to earliest line', () => {
  const l = { qty: 1, ratePaise: 100, discountPct: 0, gstRate: 0 as const };
  const r = calcDocument({ lines: [l, l, l], freightPaise: 0, packingPaise: 0, billDiscountPaise: 100, interState: false });
  expect(r.lines.map(x => x.billDiscountPaise)).toEqual([34, 33, 33]);
});
test('round off to rupee', () => {
  const r = calcDocument({ lines: [{ qty: 1, ratePaise: 9950, discountPct: 0, gstRate: 18 }], freightPaise: 0, packingPaise: 0, billDiscountPaise: 0, interState: false });
  expect(r.cgst).toBe(896); expect(r.roundOffPaise).toBe(-42); expect(r.totalPaise).toBe(11700);
});
test('fractional qty', () => { /* qty 2.5 x 4000 = 10000 gross */ });
test('fy', () => { expect(fyLabel('2026-11-30')).toBe('2026-27'); expect(fyLabel('2026-03-31')).toBe('2025-26'); expect(formatDocNo('BV', '2026-27', 1)).toBe('BV/2026-27/0001'); });
test('words', () => { expect(amountInWords(12345650)).toBe('Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only'); });
test('gstin', () => { expect(stateFromGstin('24AABCS1429B1Z8')).toBe('24'); expect(isValidGstin('24AABCS1429B1Z9')).toBe(false); });
```
Use a real valid GSTIN in the positive checksum test; compute its checksum with the implemented algorithm and verify it against one public example.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement the four files. Port the state list and words logic from the reference files.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(web): GST calculation, FY numbering, amount in words`.

### Task 3: Database schema, RLS, audit, views

**Files:**
- Create: `web/supabase/migrations/0001_schema.sql`, `web/supabase/seed.sql`
- Test: `web/supabase/tests/schema.test.sql`

**Interfaces:**
- Produces tables (all with `id uuid primary key default gen_random_uuid()`, `created_at`, `updated_at`, and `deleted_at` unless noted):
  - `app_owner(user_id uuid primary key references auth.users)`, single row, no `deleted_at`.
  - `business_settings`: single row (`id int primary key default 1 check (id = 1)`). Fields: name, address, city, state_code, pincode, gstin, pan, phone, email, bank_name, account_name, account_number, ifsc, upi_id, logo_path, signature_path, invoice_prefix default `'INV'`, terms, `locked_until date`.
  - `party`: name not null, kind (`customer|supplier|both`), gstin (nullable, unique where not null and not deleted), state_code not null, phone, address, opening_balance_paise bigint default 0. Positive means they owe us.
  - `item`: name unique (where not deleted), kind (`component|product`), unit not null default `'pcs'`, hsn, gst_rate check in (0,5,12,18,28), sale_rate_paise, purchase_rate_paise, low_stock_qty numeric.
  - `doc_counter(kind text, fy text, last_seq int, primary key(kind, fy))`
  - `invoice`: doc_no text unique, fy, seq, date, party_id, place_of_supply (state code), inter_state bool, freight/packing/bill_discount paise, taxable/cgst/sgst/igst/round_off/total paise, notes, status (`active|cancelled`), unique (fy, seq).
  - `invoice_line`: invoice_id (cascade), position, item_id, description, hsn, qty check > 0, unit, rate_paise, discount_pct, gst_rate, taxable/cgst/sgst/igst paise. No `deleted_at`.
  - `purchase` + `purchase_line`: same money columns. Plus supplier_bill_no, and `itc_eligible bool default true` per line.
  - `stock_movement`: item_id, date, qty numeric (non-zero, signed), kind (`opening|purchase|sale|made|used|adjust`), source_kind (`invoice|purchase|manual`), source_id uuid null, reason (required when kind = `adjust`), `voided bool default false`.
  - `payment`: party_id, date, direction (`in|out`), mode (`cash|bank|upi|cheque`), amount_paise > 0, reference, invoice_id null, purchase_id null.
  - `expense`: date, category, amount_paise > 0, mode, note.
  - `audit_log(id bigserial, at timestamptz default now(), table_name, row_id text, action, old jsonb, new jsonb)`, no RLS write, select owner-only.
- Produces functions and views:
  - `is_owner() returns bool` (security definer): `auth.uid() = (select user_id from app_owner)`.
  - `fy_label(d date) returns text`, matching TS `fyLabel`.
  - `audit_trigger()` attached `after insert or update or delete` to every business table.
  - `item_stock(item_id, qty)`: sum of non-voided movements.
  - `party_balance(party_id, balance_paise)` = opening + active invoices − payments in − non-deleted purchases + payments out. Soft-deleted payments are excluded.
  - `party_ledger(party_id, date, kind, ref, debit_paise, credit_paise)`, ordered rows for the statement. The running balance is computed in the app.
- RLS: enable on all tables. A `for all to authenticated using (is_owner()) with check (is_owner())` policy on each. Storage bucket `assets` (private) with the same owner check.

- [ ] **Step 1: Write failing pgTAP tests** in `schema.test.sql`:
  - a non-owner authenticated user selects 0 rows from `party`, and an insert raises
  - the owner can insert a party
  - inserting `stock_movement` with `qty = 0` raises
  - `adjust` without a reason raises
  - `item_stock` after movements `+10`, `−3`, and a voided `+5` returns `7`
  - an update on `party` creates an `audit_log` row with old and new name
  - `party_balance`: opening 1000, invoice 5000, payment in 2000 gives 4000
  - `fy_label('2026-03-31')` returns `2025-26`

  Set up users with `tests.create_supabase_user` from `basejump-supabase_test_helpers`, or insert into `auth.users` directly and `set local role authenticated` plus `request.jwt.claims`.
- [ ] **Step 2:** `npx supabase db reset && npm run test:db`. Expected: FAIL.
- [ ] **Step 3:** Write `0001_schema.sql`. In `seed.sql`, create a local owner `owner@local.test` / `password123`, insert them into `app_owner`, and add the three SMPS sample items from Global Constraints.
- [ ] **Step 4:** `npx supabase db reset && npm run test:db`. Expected: all pass.
- [ ] **Step 5:** Run `npx supabase gen types typescript --local > src/lib/database.types.ts`. Commit `feat(db): schema, RLS, audit log, stock and balance views`.

### Task 4: Atomic document RPCs

**Files:**
- Create: `web/supabase/migrations/0002_rpc.sql`
- Test: `web/supabase/tests/rpc.test.sql`

**Interfaces:**
- Produces (all `security invoker`, all raise if `not is_owner()`):
  - `save_invoice(p_id uuid, p_header jsonb, p_lines jsonb) returns table(id uuid, doc_no text)`. If `p_id` is new: lock `doc_counter` row (`kind = 'invoice'`, `fy = fy_label(date)`) with `insert … on conflict do update … returning`, assign seq and build `no`. If `p_id` exists: update the header (fy, seq and no stay the same; changing the date to a different FY raises `'cannot move invoice to another financial year'`), delete its lines and its `stock_movement` rows, and reinsert. Each line inserts a `sale` movement with `qty = -line.qty`. Raises `'month locked'` if the date ≤ `locked_until`, or the old date ≤ `locked_until` on edit. The header JSON keys equal the `invoice` column names. The line keys equal the `invoice_line` column names.
  - `save_purchase(p_id uuid, p_header jsonb, p_lines jsonb) returns uuid`. Same pattern, `purchase` movements with `+qty`. No numbering.
  - `cancel_invoice(p_id uuid)`: status → `cancelled`, movements `voided = true`. Respects the month lock.
  - `restore_invoice(p_id uuid)`: the reverse.
  - `set_deleted(p_table text, p_id uuid, p_deleted bool)` for `purchase|payment|expense|party|item`. Sets or clears `deleted_at`. For `purchase`, it also voids or unvoids its movements. `party` and `item` raise `'in use'` if referenced by active documents.

- [ ] **Step 1: Write failing pgTAP tests:**
  - **new invoice:** returns `doc_no` like `INV/2026-27/0001`, and the second gets `…/0002`
  - **idempotent retry:** calling `save_invoice` twice with the same `p_id` and payload leaves 1 invoice, `last_seq = 1`, and stock moved once
  - **edit:** save with item A qty 5, then edit to item B qty 2. `item_stock` A goes back to 0 and B is −2.
  - **atomic:** a payload whose second line has `qty = 0` raises, and no invoice, line or movement remains
  - **negative stock allowed:** selling 3 of an item with 0 stock succeeds, and stock is −3
  - **cancel/restore:** stock and `party_balance` after cancel equal the values before the invoice. After restore, they equal the values with the invoice.
  - **month lock:** with `locked_until = '2026-10-31'`, saving an invoice dated `2026-10-15` raises `month locked`
  - **cancelled numbers:** after cancelling `…/0001`, the next new invoice gets `…/0002`
  - **purchase delete/restore** moves stock by −qty and +qty
- [ ] **Step 2:** Run `npm run test:db`. Expected: FAIL.
- [ ] **Step 3:** Write `0002_rpc.sql`.
- [ ] **Step 4:** `npx supabase db reset && npm run test:db`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(db): atomic invoice/purchase RPCs with numbering and month lock`.

### Task 5: Auth, app shell, save status

**Files:**
- Create: `web/src/lib/supabase/server.ts`, `web/src/lib/supabase/client.ts`, `web/middleware.ts`, `web/src/app/login/page.tsx`, `web/src/app/login/actions.ts`, `web/src/app/(app)/layout.tsx`, `web/src/components/Nav.tsx`, `web/src/components/SaveStatus.tsx`, `web/src/lib/save.ts`
- Test: `web/src/lib/save.test.ts`

**Interfaces:**
- Produces:
```ts
export type SaveResult<T = { id: string }> = { ok: true; data: T } | { ok: false; error: string };
export function toSaveError(e: unknown): string; // Postgres 'month locked' -> "This month is locked (GST filed). Unlock it in Settings to change it."; network -> "No internet. Not saved — tap Retry."; else message
export function useSave<A, T>(action: (a: A) => Promise<SaveResult<T>>): { state: 'idle'|'saving'|'saved'|'error'; error?: string; run: (a: A) => Promise<SaveResult<T>> };
// SaveStatus: <SaveStatus state error onRetry />
export async function createServerSupabase(): Promise<SupabaseClient<Database>>;
```
- Navigation: a bottom bar on mobile (Home, Invoices, Items, Parties, More). A sidebar on desktop (≥ 1024px) with all sections. `More` opens Purchases, Payments, Expenses, Reports, Settings.
- Unauthenticated users go to `/login`. A logged-in user who is not in `app_owner` sees "This account is not the owner" and is signed out.

- [ ] **Step 1:** Write failing tests for `toSaveError`, covering the three mappings, and for `useSave` state transitions (`saving` then `saved`, `saving` then `error`; a second `run` while saving returns the in-flight promise). Use `@testing-library/react`'s `renderHook`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Login uses email + password via a server action.
- [ ] **Step 4:** Run `npm test`. Then `npm run dev`, log in as the seed owner, and confirm the shell renders at 360px and 1280px.
- [ ] **Step 5:** Commit `feat(web): auth, app shell, save status`.

### Task 6: Settings (business details, logo, signature)

**Files:**
- Create: `web/src/app/(app)/settings/page.tsx`, `.../settings/actions.ts`, `web/src/lib/schemas.ts` (start file)
- Test: `web/src/lib/schemas.test.ts`

**Interfaces:**
- Produces: `businessSchema` (Zod; GSTIN optional but `isValidGstin` when present; `state_code` must be in `GST_STATES`), `saveBusiness(input): Promise<SaveResult>`, `uploadAsset(kind: 'logo'|'signature', file: File): Promise<SaveResult<{ path: string }>>` (max 1 MB, png/jpg, stored at `assets/{kind}.{ext}`, upsert), `getBusiness(): Promise<BusinessSettings>`.
- On first login with an empty `business_settings`, Home redirects to Settings with the banner "Fill your business details to start billing".

- [ ] **Step 1:** Write failing schema tests: an invalid GSTIN is rejected, an empty GSTIN is accepted, an unknown state code is rejected.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the form with `useSave` + `SaveStatus`. When the GSTIN is filled, prefill the state code from `stateFromGstin`.
- [ ] **Step 4:** Run tests. Then save in the browser, reload, and confirm the values persist and the logo preview shows.
- [ ] **Step 5:** Commit `feat(web): business settings with logo and signature`.

### Task 7: Items and stock register

**Files:**
- Create: `web/src/app/(app)/items/page.tsx`, `.../items/[id]/page.tsx`, `.../items/actions.ts`, `web/src/components/StockEntryForm.tsx`
- Modify: `web/src/lib/schemas.ts`
- Test: `web/src/lib/schemas.test.ts`, `web/src/lib/register.test.ts`

**Interfaces:**
- Produces: `itemSchema`, `stockEntrySchema` (kind `opening|made|used|adjust`, qty > 0, reason required for `adjust`), `saveItem`, `saveStockEntry(input): Promise<SaveResult>` (sign: `opening`, `made` +, `used` −, `adjust` takes a signed qty from the form's In/Out toggle), `deleteItem(id)` via `set_deleted`.
- `web/src/lib/register.ts`: `withRunningBalance(rows: { date: string; qty: number }[]): { date: string; qty: number; balance: number }[]`, sorted by date then created order.
- Item list: name, kind filter (All / Components / Products), current stock, red "Low" badge when stock ≤ `low_stock_qty`, search box.
- Item page: header with stock. A register table (Date, Type, Ref with link to the document, In, Out, Balance). Buttons: Made, Used, Adjust (Made only for products, Used only for components).

- [ ] **Step 1:** Write failing tests for `withRunningBalance` (three rows give balances 10, 7, 12) and for `stockEntrySchema` (`adjust` without a reason fails).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. In the browser: create an item with opening stock 100, add Used 30, and confirm the register shows a balance of 70.
- [ ] **Step 5:** Commit `feat(web): items and stock register`.

### Task 8: Parties and ledger

**Files:**
- Create: `web/src/app/(app)/parties/page.tsx`, `.../parties/[id]/page.tsx`, `.../parties/actions.ts`
- Modify: `web/src/lib/schemas.ts`
- Test: `web/src/lib/schemas.test.ts`

**Interfaces:**
- Produces: `partySchema` (the opening balance form has an amount plus a "They owe us / We owe them" toggle, stored signed), `saveParty`, `deleteParty`, `getPartyLedger(partyId): Promise<{ rows: LedgerRow[]; balancePaise: number }>` using `party_ledger` + `withRunningBalance`-style accumulation in paise.
- List: name, phone, balance labelled "To receive ₹X" (green) or "To pay ₹X" (red), filter Customers / Suppliers, search.
- Party page: ledger table, a "Receive payment" / "Pay" button (linking to Task 12's form prefilled), and a "Statement PDF" button (Task 13).

- [ ] **Step 1:** Write failing tests: the GSTIN prefills the state, and the opening balance sign follows the toggle.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. In the browser, create a customer with opening "They owe us ₹1,000" and confirm the list shows "To receive ₹1,000.00".
- [ ] **Step 5:** Commit `feat(web): parties with ledger`.

### Task 9: Invoice builder, list, view, cancel

**Files:**
- Create: `web/src/app/(app)/invoices/page.tsx`, `.../invoices/new/page.tsx`, `.../invoices/[id]/page.tsx`, `.../invoices/[id]/edit/page.tsx`, `.../invoices/actions.ts`, `web/src/components/InvoiceForm.tsx`
- Modify: `web/src/lib/schemas.ts`
- Test: `web/src/app/(app)/invoices/build.test.ts`

**Interfaces:**
- Consumes: `calcDocument`, `save_invoice`, `cancel_invoice`, `restore_invoice`, `item_stock`.
- Produces:
```ts
export const invoiceInputSchema; // { id: uuid (client-generated via crypto.randomUUID), date, partyId, placeOfSupply, lines: {itemId, description, hsn, qty, unit, ratePaise, discountPct, gstRate}[] (min 1), freightPaise, packingPaise, billDiscountPaise, notes }
export function buildInvoicePayload(input: InvoiceInput, businessStateCode: string): { header: Record<string, unknown>; lines: Record<string, unknown>[] }; // runs calcDocument; interState = placeOfSupply !== businessStateCode
export async function saveInvoice(input: InvoiceInput): Promise<SaveResult<{ id: string; docNo: string }>>; // validates, buildInvoicePayload, rpc('save_invoice')
export async function cancelInvoice(id: string): Promise<SaveResult>;
```
- The client never sends totals. The server recomputes them.
- Form behaviour:
  - Pick a party. Place of supply defaults to the party state.
  - Add lines by searching items. Rate, HSN and GST prefill from the item.
  - A live totals panel uses the same `calcDocument`.
  - A line whose qty exceeds current stock shows an amber "Only N in stock" warning. It never blocks saving.
  - The Save button is disabled while `state === 'saving'`.
  - The unsent form autosaves to `localStorage['draft:invoice']` and clears on success.
- List: number, date, party, total, status. Filter by month. Search by number or party.
- View: on-screen preview, then the buttons Share PDF (Task 10), Edit, Cancel invoice (confirm dialog) and Restore (if cancelled).

- [ ] **Step 1:** Write failing tests for `buildInvoicePayload`: same state gives cgst/sgst, a different state gives igst, totals equal the `calcDocument` output, and the payload has no client-supplied totals.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. In the browser, create an invoice for 10 × SMPS 12V 2A. Confirm the number is `INV/2026-27/0001` and item stock drops by 10. Edit to 8 and confirm stock moves by 8 in total. Cancel and confirm stock is restored. Stop the local Supabase (`npx supabase stop`), press Save, and confirm `Not saved — Retry` shows and the form is kept.
- [ ] **Step 5:** Commit `feat(web): invoice create, edit, cancel`.

### Task 10: Invoice PDF and share

**Files:**
- Create: `web/src/pdf/InvoicePdf.tsx`, `web/src/app/api/pdf/invoice/[id]/route.ts`, `web/src/components/SharePdfButton.tsx`, `web/src/lib/upi.ts`
- Test: `web/src/lib/upi.test.ts`, `web/src/pdf/InvoicePdf.test.tsx`
- Reference: `src/utils/upiHelper.ts`, `src/features/templates/ModernTemplate.tsx`

**Interfaces:**
- Produces: `upiUri({ upiId, payeeName, amountPaise, note }): string` (`upi://pay?pa=…&pn=…&am=1234.50&cu=INR&tn=…`, with values URL-encoded). `GET /api/pdf/invoice/[id]` returns `application/pdf` with filename `{doc_no with / replaced by -}.pdf`, and 401 if not the owner. `SharePdfButton({ url, filename })`: fetch the blob, then `navigator.canShare({ files })` → `navigator.share`, otherwise download.
- PDF content (A4):
  - business block with logo, GSTIN and address
  - the title "TAX INVOICE"; when cancelled, the title becomes "CANCELLED" across the page
  - invoice number and date, place of supply
  - buyer block
  - line table: #, Description, HSN, Qty, Unit, Rate, Disc %, Taxable, GST %, Tax
  - freight and packing rows, bill discount
  - tax summary by rate (CGST/SGST or IGST)
  - round off, grand total, amount in words
  - bank details, UPI QR (only when `upi_id` is set and the total > 0), terms, signature image, "Authorised Signatory"

- [ ] **Step 1:** Write failing tests: `upiUri` encodes the name with spaces and formats the amount to 2 decimals. Render `InvoicePdf` with fixture data to a buffer (`renderToBuffer`), then assert the buffer starts with `%PDF` and its size is > 1000 bytes.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Open the PDF in the browser and check it fits one A4 page for a 15-line invoice. On a phone (or Chrome device mode with the share API), confirm the share sheet appears.
- [ ] **Step 5:** Commit `feat(web): invoice PDF with UPI QR and share`.

### Task 11: Purchases

**Files:**
- Create: `web/src/app/(app)/purchases/page.tsx`, `.../purchases/new/page.tsx`, `.../purchases/[id]/page.tsx`, `.../purchases/[id]/edit/page.tsx`, `.../purchases/actions.ts`
- Modify: `web/src/components/InvoiceForm.tsx`, renamed and generalised to `DocumentForm.tsx` with `mode: 'invoice'|'purchase'`
- Test: `web/src/app/(app)/purchases/build.test.ts`

**Interfaces:**
- Produces: `purchaseInputSchema` (the invoice schema plus `supplierBillNo`, a per-line `itcEligible`, and parties limited to `supplier|both`), `buildPurchasePayload`, `savePurchase`, `deletePurchase(id)` / `restorePurchase(id)` via `set_deleted`.
- Purchase lines use the item `purchase_rate_paise` as the default rate. Interstate = supplier state ≠ business state.

- [ ] **Step 1:** Write failing tests for `buildPurchasePayload`: ITC flag carried per line, IGST for an other-state supplier.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Check that the invoice tests still pass after the form refactor.
- [ ] **Step 4:** Run all tests. In the browser, enter a purchase of 500 × PCB SMPS-12-2 and confirm the register shows +500 with a link to the purchase.
- [ ] **Step 5:** Commit `feat(web): purchases`.

### Task 12: Payments and expenses

**Files:**
- Create: `web/src/app/(app)/payments/page.tsx`, `.../payments/actions.ts`, `web/src/app/(app)/expenses/page.tsx`, `.../expenses/actions.ts`
- Modify: `web/src/lib/schemas.ts`
- Test: `web/src/lib/schemas.test.ts`

**Interfaces:**
- Produces: `paymentSchema` (direction, mode, amount > 0, date, partyId, optional invoiceId or purchaseId, reference), `savePayment`, `deletePayment`, `expenseSchema`, `saveExpense`, `deleteExpense`. The form is reachable with `?party=<id>&direction=in`. Expense categories come from a free-text field with suggestions from previous categories (`select distinct category`).
- Payments list: date, party, In / Out, mode, amount, with a month filter. Expenses list: date, category, amount, with a month filter and a month total.

- [ ] **Step 1:** Write failing tests: amount 0 is rejected, and a payment with both `invoiceId` and `purchaseId` is rejected.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. In the browser, receive ₹2,000 from the Task 8 customer and confirm the balance updates on the parties list.
- [ ] **Step 5:** Commit `feat(web): payments and expenses`.

### Task 13: Party statement PDF

**Files:**
- Create: `web/src/pdf/StatementPdf.tsx`, `web/src/app/api/pdf/statement/[partyId]/route.ts`
- Test: `web/src/pdf/StatementPdf.test.tsx`

**Interfaces:**
- Consumes: `getPartyLedger`, `SharePdfButton`.
- Produces: `GET /api/pdf/statement/[partyId]?from=YYYY-MM-DD&to=YYYY-MM-DD`. The opening balance is computed as of `from`. Columns: Date, Particulars, Debit, Credit, Balance. The footer says "Closing balance: ₹X (to receive / to pay)".

- [ ] **Step 1:** Write a failing render test (`%PDF` header) with fixture rows. Assert that the opening-as-of-`from` helper `openingAsOf(rows, from)` sums only the earlier rows.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Share a statement from the party page.
- [ ] **Step 5:** Commit `feat(web): party statement PDF`.

### Task 14: Home dashboard

**Files:**
- Modify: `web/src/app/(app)/page.tsx`
- Create: `web/supabase/migrations/0003_dashboard.sql` (`dashboard_summary(p_today date)` returns json)
- Test: `web/supabase/tests/dashboard.test.sql`

**Interfaces:**
- Produces: `dashboard_summary` → `{ today_sales_paise, month_sales_paise, to_receive_paise, to_pay_paise, low_stock: [{item_id, name, qty}] }`, counting only active, non-deleted rows.
- UI: three big quick buttons on top (New Invoice, New Purchase, Receive Payment), then tiles for the four numbers, the low-stock list, and the last 5 invoices.

- [ ] **Step 1:** Write a failing pgTAP test: with one active and one cancelled invoice today, `today_sales_paise` equals only the active total. `to_receive` sums only positive balances.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests and check the page at 360px.
- [ ] **Step 5:** Commit `feat(web): home dashboard`.

### Task 15: Reports and CA Excel export

**Files:**
- Create: `web/src/reports/gstr.ts`, `web/src/app/(app)/reports/page.tsx`, `web/src/app/api/export/[report]/route.ts`
- Test: `web/src/reports/gstr.test.ts`

**Interfaces:**
- Produces (pure, over plain invoice/purchase rows with lines):
```ts
export function classifySale(inv: { partyGstin: string | null; interState: boolean; totalPaise: number }): 'B2B' | 'B2CL' | 'B2CS'; // B2CL = no GSTIN && interState && total > 1,00,000 rupees
export function gstr1(invoices: InvoiceRow[]): { b2b: Row[]; b2cl: Row[]; b2cs: Row[]; hsn: Row[] }; // b2cs grouped by place_of_supply + rate; hsn grouped by hsn + rate with qty, taxable, tax
export function gstr3b(invoices: InvoiceRow[], purchases: PurchaseRow[]): { outward: TaxTotals; itc: TaxTotals; net: TaxTotals }; // itc only itc_eligible lines of non-deleted purchases
```
- `GET /api/export/[report]?month=YYYY-MM` for `sales|purchases|gstr1|gstr3b|stock|expenses` returns `.xlsx`. GSTR-1 is one workbook with sheets `b2b`, `b2cl`, `b2cs`, `hsn`, using the column headings of the GST offline tool templates. Only active invoices and non-deleted purchases are included.
- The Reports page has a month picker, on-screen summary numbers, and one download button per report, plus "Download all (CA pack)", which returns one workbook containing every report as its own sheet.

- [ ] **Step 1: Write failing tests:**
  - `classifySale`: GSTIN → B2B. No GSTIN, inter-state, ₹1,50,000 → B2CL. No GSTIN, inter-state, ₹90,000 → B2CS. No GSTIN, intra-state, ₹5,00,000 → B2CS.
  - `gstr3b`: an ineligible ITC line is excluded.
  - `gstr1`: a cancelled invoice is excluded.
  - HSN totals sum to the line totals.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Download each report and open it in Excel or LibreOffice to check the headings and totals.
- [ ] **Step 5:** Commit `feat(web): reports and CA Excel export`.

### Task 16: Recycle bin, month lock, full export

**Files:**
- Modify: `web/src/app/(app)/settings/page.tsx`, `.../settings/actions.ts`
- Create: `web/src/app/(app)/settings/bin/page.tsx`, `web/src/app/api/export/all/route.ts`
- Test: `web/src/app/api/export/all/export.test.ts`

**Interfaces:**
- Produces:
  - `setLockedUntil(date | null): Promise<SaveResult>`. The UI reads "GST filed up to: [month] — Lock". Unlocking needs a confirm dialog.
  - The recycle bin lists cancelled invoices and deleted purchases, payments, expenses, parties and items, each with a Restore button (`restore_invoice` / `set_deleted(…, false)`).
  - `GET /api/export/all` returns a `.xlsx` with one sheet per table (all rows, including deleted ones and the audit log), filename `billvibe-backup-YYYY-MM-DD.xlsx`.
- [ ] **Step 1:** Write a failing test: `buildFullExport(tables: Record<string, object[]>)` returns a workbook with one sheet per key and a header row equal to the object keys.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. In the browser, delete a payment, restore it from the bin, and confirm the balance returns. Lock October and confirm editing an October invoice shows the locked message.
- [ ] **Step 5:** Commit `feat(web): recycle bin, month lock, full export`.

### Task 17: Nightly encrypted backup and restore runbook

**Files:**
- Create: `.github/workflows/backup.yml`, `docs/RESTORE.md`

**Interfaces:**
- Consumes GitHub secrets: `SUPABASE_DB_URL` (session pooler connection string, port 5432) and `AGE_PUBLIC_KEY`.
- Workflow:
  - cron `30 20 * * *` (02:00 IST) plus `workflow_dispatch`
  - install `postgresql-client-17` and `age`
  - `pg_dump "$SUPABASE_DB_URL" --no-owner --no-privileges -n public -n auth -n storage -Fc | age -r "$AGE_PUBLIC_KEY" > billvibe-$(date +%F).dump.age`
  - `actions/upload-artifact` with `retention-days: 30`
  - the job fails loudly if the dump is under 10 KB
- `RESTORE.md` covers:
  - generating the key pair (`age-keygen`), with the private key stored offline by the user
  - downloading the artifact
  - `age -d -i key.txt file | pg_restore --no-owner -d <target>`
  - verifying row counts

- [ ] **Step 1:** Write the workflow and the runbook.
- [ ] **Step 2:** Run it against the production project (after Task 18 creates it), or a scratch Supabase project, via `workflow_dispatch`. Expected: green run, with an artifact over 10 KB.
- [ ] **Step 3:** Restore that artifact into a second scratch project following `RESTORE.md`. Compare row counts of `invoice`, `stock_movement`, `party` and `audit_log` with the source. Expected: equal. Record the date and the result in `RESTORE.md`.
- [ ] **Step 4:** Commit `ops: nightly encrypted database backup and restore runbook`.

### Task 18: E2E smoke, production setup, deploy, old code removal

**Files:**
- Create: `web/e2e/smoke.spec.ts`, `web/playwright.config.ts`
- Delete: old app files at the repo root (`src/`, `tests/`, `supabase/`, `scripts/`, `public/`, `index.html`, `vite.config.ts`, `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.js`, `tailwind.config.js`, `.env.example`). Replace `README.md` with a short README for `web/`.

**Interfaces:**
- The E2E runs against local Supabase plus `npm run dev`.

- [ ] **Step 1: Write the Playwright smoke test** at a 390×844 viewport. It must:
  - log in
  - create an item with opening stock 20 and a customer
  - create an invoice for 5
  - confirm the number `INV/…/0001` and the item stock 15
  - receive a payment
  - confirm the party balance equals invoice total − payment
  - open the PDF route and assert the status is 200 with `content-type: application/pdf`
- [ ] **Step 2:** Run `npm run e2e`. Expected: PASS. Fix any failing app code.
- [ ] **Step 3: Set up production (needs the user, so ask before each external action):**
  - create a new Supabase project in the Mumbai region
  - `npx supabase link` and `npx supabase db push`
  - create the owner user in the dashboard and insert their id into `app_owner`
  - **disable sign-ups** in Auth settings
  - create a Vercel project with root `web/` and set the env vars
  - add the backup secrets, then run Task 17 Steps 2–3
- [ ] **Step 4:** Log in on the production URL from a phone, create the business settings, and delete nothing. Hand over to the owner to enter opening stock and dues.
- [ ] **Step 5:** Delete the old app files and update the README. Run `npm test && npm run test:db && npm run e2e` in `web/`. Expected: all green. Commit `chore: remove old Vite app, deploy notes`.
