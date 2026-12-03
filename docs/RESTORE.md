# Munim backup and restore

The data is kept safe three ways:

1. **Nightly backup to Google Drive.** At 02:00 IST every night, the GitHub Action `.github/workflows/backup.yml` puts three readable files in the owner's Drive, in the folder **Munim backups**:
   - `Munim-backup-YYYY-MM-DD.xlsx`: everything in plain words, as Excel sheets. Amounts are in rupees. Sheets: Summary, Parties (with balances), Invoices, Invoice items, Payments, Purchases, Purchase items, Expenses, Items and stock, Stock movements, Workers, Attendance changes, Worker payments, Shops. It opens on a phone (Google Sheets) or a computer (Excel).
   - `munim-database-YYYY-MM-DD.sql`: the whole database as text. It rebuilds the app exactly.
   - `munim-logins-YYYY-MM-DD.sql`: the login accounts, so the rebuilt app keeps the same owners.

   **daily** keeps the last 31 days. **monthly** keeps the copy from the 1st of every month, forever. GitHub emails you if a night fails.

   The files are not encrypted, by the owner's choice, so he can open them himself. Anyone who can open that Drive folder can read the business data, so do not share the folder.
2. **Download any time.** In the app, go to Settings → Download full backup (Excel).
3. **Inside the database.** Nothing is ever hard-deleted. Every change is recorded in the change history, with the old and new values.

## One-time setup

1. **Connect the owner's Google Drive.** On the computer, run:
   ```
   rclone config create gdrive drive scope=drive.file
   ```
   A browser opens. Sign in as **bharatbhalala59@gmail.com** and press Allow. With `drive.file`, the backup job can see only the files it creates, and nothing else in the Drive.
2. **Give GitHub the two secrets.** In PowerShell, run each command yourself. Never put these values in chat.
   ```
   Get-Content "$env:APPDATA\rclone\rclone.conf" -Raw | gh secret set RCLONE_CONFIG --repo Dhruv6576/Bill-Vibe-Web
   gh secret set SUPABASE_DB_URL --repo Dhruv6576/Bill-Vibe-Web
   ```
   For the second command, paste the **Session pooler** connection string, with the database password filled in. Find it in Supabase dashboard → Connect.
3. **Test it.** Go to GitHub → Actions → "Nightly database backup" → Run workflow. It should finish green, and Drive should show **Munim backups/daily** with the three files. Open the Excel file and check the numbers match the app.

## Own Google sign-in key (do this once)

rclone's shared Google sign-in is being retired, and the nightly upload stops working when it goes. Give the backup its own key. It's free and takes about 10 minutes:

1. Open https://console.cloud.google.com, signed in as bharatbhalala59@gmail.com. Create a project named **Munim Backup**.
2. Go to APIs & Services → Library → **Google Drive API** → Enable.
3. Go to Google Auth Platform (OAuth consent screen) → Get started:
   - App name: **Munim Backup**. Support email: his Gmail.
   - Audience: **External**.
   - Contact email: his Gmail. Agree and create.
4. Go to Audience → press **Publish app** (In production). Without this, Google stops the backup every 7 days. The app only asks for the `drive.file` scope, so Google does not need to review it.
5. Go to Clients → **Create client** → type **Desktop app** → name it "Munim Backup" → Create. Keep the **Client ID** and **Client secret** window open.
6. On the computer, run `powershell -ExecutionPolicy Bypass -File .\setup-backup.ps1`. Paste the Client ID, then the secret (it stays hidden), then sign in and press Allow. The database password step can be skipped if nothing changed: press Ctrl+C after "Drive connected."

## Restore (into a new Supabase project)

1. Create a new Supabase project in the Mumbai region, and copy its Session pooler connection string as `$TARGET`.
2. Download `munim-logins-…sql` and `munim-database-…sql` for the day you want from Drive.
3. Restore. The logins come first, so the owner link still matches:
   ```
   psql "$TARGET" -f munim-logins-YYYY-MM-DD.sql
   psql "$TARGET" -f munim-database-YYYY-MM-DD.sql
   ```
4. Re-run the storage migrations, which create the bucket and its rules for logo and signature:
   ```
   psql "$TARGET" -f web/supabase/migrations/0003_storage.sql
   psql "$TARGET" -f web/supabase/migrations/0013_books_storage.sql
   ```
   Then upload the logo and signature again in Settings.
5. In the new project's dashboard, set **Auth → disable sign-ups** and **API → max rows = 100000**.
6. Point the app at the new project by updating `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel, then redeploy.

## Check the restore

Run on both the old and the new database. The numbers must be equal:

```sql
select (select count(*) from invoice) invoices, (select count(*) from stock_movement) movements,
       (select count(*) from party) parties, (select count(*) from audit_log) audit,
       (select sum(total_paise) from invoice where status = 'active') sales;
```

## Restore test log

| Date | Backup used | Result |
|------|-------------|--------|
| _not yet run: do this before go-live_ | | |
