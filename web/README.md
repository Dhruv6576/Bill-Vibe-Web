# BillVibe

Billing, stock register and accounts for one owner: GST invoices, purchases, party ledger, payments, expenses, and CA reports.
Built with Next.js and Supabase. Supabase is the only place data is stored.

## Develop

```
npm install
cp .env.example .env.local     # put your Supabase URL and anon key here
npm run dev
```

## Tests

| Command | What it checks |
|---|---|
| `npm test` | GST math, numbering, forms, reports, PDFs |
| `npm run test:db` | All SQL (tables, RLS, atomic save functions, views) on an in-process Postgres (PGlite). No Docker needed. |
| `npm run typecheck` | TypeScript |
| `E2E_EMAIL=… E2E_PASSWORD=… npm run e2e` | Full flow in a browser against a **scratch** Supabase project |

## Go-live checklist (one time)

1. Create a Supabase project in the Mumbai region.
2. Apply the database migrations, either with `npx supabase link` followed by `npx supabase db push`, or by pasting each file in `supabase/migrations/` (in order) into the SQL editor.
3. Supabase dashboard → Authentication → create the owner user (email and password).
4. In the SQL editor: `insert into app_owner (user_id) select id from auth.users where email = '<owner email>';`
5. Authentication → Sign In / Providers: **turn off "Allow new users to sign up"**.
6. Settings → API (Data API): set **Max rows = 100000**.
7. Vercel: import the repo, set the root directory to `web`, and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
8. Backups: follow `../docs/RESTORE.md` (one-time setup, then one test restore).
9. Log in, fill in Settings, then enter opening stock per item and the opening balance per party.

## Where things live

- `supabase/migrations/`: schema, row-level security, audit log, and the atomic save functions (`save_invoice`, `save_purchase`, …)
- `src/lib/gst.ts`: tax calculation. `src/lib/document.ts`: the server recomputes every amount before saving.
- `src/app/(app)/`: screens. `src/app/api/`: PDF, Excel and backup downloads.
