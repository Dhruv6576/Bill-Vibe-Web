# Munim backup and restore

The data is kept safe three ways:

1. **Nightly backup to Google Drive.** At 02:00 IST every night, the GitHub Action `.github/workflows/backup.yml` puts three readable files in the owner's Drive, in the folder **Munim backups**:
   - `Munim-backup-YYYY-MM-DD.xlsx`: everything in plain words, as Excel sheets. Amounts are in rupees. Sheets: Summary, Parties (with balances), Invoices, Invoice items, Payments, Purchases, Purchase items, Expenses, Items and stock, Stock movements, Workers, Attendance changes, Worker payments, Shops. It opens on a phone (Google Sheets) or a computer (Excel).
   - `munim-database-YYYY-MM-DD.sql`: the whole database as text. It rebuilds the app exactly.
   - `munim-logins-YYYY-MM-DD.sql`: the login accounts, so the rebuilt app keeps the same owners.

   - **Proofs/**: every proof photo (cheque, UPI screenshot, bill) attached in the app, named like `2026-12-05 P.TEK AQUA payment 1a2b3c4d.jpg`. Photos are only added, never removed from Drive. This needs the Supabase S3 key: run `setup-proof-backup.ps1` once (instructions at the top of that file).

   Folders: **Munim backups / 2026 / 12 December /** with three folders inside: **Excel**, **Database** and **Logins**. Every day is kept, forever (about 0.5 GB a year). GitHub emails you if a night fails.

   The files are not encrypted, by the owner's choice, so he can open them himself. Anyone who can open that Drive folder can read the business data, so do not share the folder.
2. **Download any time.** On the admin site: Manual backup → Download full backup (Excel).
3. **Inside the database.** Nothing is ever hard-deleted. Every change is recorded in the change history, with the old and new values.

## One-time setup

1. **Make the owner's own Google sign-in key** (next section).
2. **Run the setup script** on the computer: `powershell -ExecutionPolicy Bypass -File .\setup-backup.ps1`. It connects the Drive with that key (sign in as the Google account that keeps the backups, press Allow) and saves both GitHub secrets. With `drive.file`, the backup job can see only the files it creates, and nothing else in the Drive.
3. **Test it.** Go to GitHub → Actions → "Nightly database backup" → Run workflow. It should finish green, and Drive should show **Munim backups/<year>/<month>** with the Excel, Database and Logins folders. Open the Excel file and check the numbers match the app.

## Own Google sign-in key (do this once)

The backup uses only the owner's own Google key, never rclone's shared one (which is being retired). It's free and takes about 10 minutes. Once published, it keeps working with no renewal, as long as the backup runs at least once every 6 months and nobody removes "Munim Backup" from the Google account's third-party access page.

1. Open https://console.cloud.google.com, signed in as the Google account that owns the project (the project lives there; the backups still go to the owner's Drive, chosen at the sign-in in step 7). Create a project named **Munim Backup**. Then IAM & Admin → IAM → Grant access → the second Google account, role **Owner**, so the key survives if one account is lost.
2. Go to APIs & Services → Library → **Google Drive API** → Enable.
3. Go to Google Auth Platform (OAuth consent screen) → Get started:
   - App name: **Munim Backup**. Support email: his Gmail.
   - Audience: **External**.
   - Contact email: his Gmail. Agree and create.
4. Go to Data Access → Add or remove scopes → search `drive.file` → tick `.../auth/drive.file` → Update → Save.
5. Go to Audience → press **Publish app** → Confirm. Status must say **In production**. Without this, Google stops the backup every 7 days. `drive.file` is a non-sensitive scope, so Google does not need to review it.
6. Go to Clients → **Create client** → type **Desktop app** → name it "Munim Backup" → Create. Keep the **Client ID** and **Client secret** window open.
7. On the computer, run `powershell -ExecutionPolicy Bypass -File .\setup-backup.ps1`. Paste the Client ID, then the secret (it stays hidden), then sign in and press Allow. If Google shows "hasn't verified this app", press Advanced → Go to Munim Backup. At the database password prompt, press Enter to keep the saved one.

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

## App key: phone and backup codes both lost

In the Supabase dashboard, open SQL Editor and run this. Both shops then open with only the PIN or password again:

```sql
update key_setting set enabled = false;
```

Then connect a new phone and print new codes on the admin site, under App lock.

## Admin site

A second address for the same code (Vercel project with `MUNIM_SITE=admin`). It controls the app lock, shows where the nightly backup is saved and whether it worked, and gives the full Excel backup. Its login is separate from the shop logins and opens with email and password only. To make a login an admin, create the user in the Supabase dashboard (Authentication, Users), then run in SQL Editor:

```sql
insert into app_admin select id from auth.users where email = 'the admin email';
```

## Restore test log

| Date | Backup used | Result |
|------|-------------|--------|
| _not yet run: do this before go-live_ | | |
