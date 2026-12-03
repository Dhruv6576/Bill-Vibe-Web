# BillVibe backup and restore

The database is backed up three ways:

1. **Nightly encrypted dump to Google Drive.** The GitHub Action `.github/workflows/backup.yml` runs at 02:00 IST and saves to Drive: 31 daily copies, plus one monthly copy kept forever.
2. **Manual Excel export.** In the app, go to Settings → Download full backup. It contains every table, including deleted rows and the audit log.
3. **Inside the database.** Nothing is ever hard-deleted. Every change is recorded in `audit_log`, with the old and new values.

## One-time setup (Windows, about 15 minutes)

Steps 1 to 3 are on your computer, step 4 is in GitHub, and step 5 checks that it works.

1. **Install the two tools.** In a terminal, run:
   ```
   winget install FiloSottile.age
   winget install Rclone.Rclone
   ```
2. **Make the backup key.** Run:
   ```
   age-keygen -o munim-backup-key.txt
   ```
   This prints a public key that starts with `age1…`. **Keep `munim-backup-key.txt` offline**, in two places: for example a USB drive and a printed copy. Without it, no backup can be opened. Never commit it, never upload it, and never keep it in the same Drive as the backups.
3. **Connect Google Drive.** Run:
   ```
   rclone config create gdrive drive scope=drive.file
   ```
   A browser opens. Sign in with the Google account that should hold the backups, and press Allow. With `drive.file`, the backup job can see only the files it creates.
4. **Give GitHub the three secrets.** Run each command yourself and paste the value when it asks. Never put these values in chat.
   ```
   gh secret set AGE_PUBLIC_KEY --repo Dhruv6576/Bill-Vibe-Web
   gh secret set SUPABASE_DB_URL --repo Dhruv6576/Bill-Vibe-Web
   gh secret set RCLONE_CONFIG --repo Dhruv6576/Bill-Vibe-Web < "%APPDATA%cloneclone.conf"
   ```
   - `AGE_PUBLIC_KEY` is the `age1…` line from step 2.
   - `SUPABASE_DB_URL` is the **Session pooler** connection string, with your database password filled in. Find it in Supabase dashboard → Connect.
5. **Test it.** Go to GitHub → Actions → "Nightly database backup" → Run workflow. It should finish green, and a **Munim backups/daily** folder should appear in Drive with two `.dump.age` files.

After that it runs every night at 02:00 IST:
- **Munim backups/daily** keeps the last 31 days.
- **Munim backups/monthly** keeps the copy from the 1st of every month, forever.
- If a night fails, GitHub emails you.

## Restore (into a new Supabase project)

1. Create a new Supabase project in the Mumbai region, and copy its Session pooler connection string as `$TARGET`.
2. Download the two `.dump.age` files for the day you want from Google Drive (Munim backups/daily or monthly).
3. Decrypt both files:
   ```
   age -d -i billvibe-backup-key.txt billvibe-auth-YYYY-MM-DD.dump.age   > auth.dump
   age -d -i billvibe-backup-key.txt billvibe-public-YYYY-MM-DD.dump.age > public.dump
   ```
4. Restore. The login comes first, so the owner link still matches:
   ```
   pg_restore --no-owner --data-only -d "$TARGET" auth.dump
   pg_restore --no-owner --clean --if-exists -d "$TARGET" public.dump
   ```
5. Re-run the storage migration, which creates the bucket for logo and signature:
   ```
   psql "$TARGET" -f web/supabase/migrations/0003_storage.sql
   ```
   Then upload the logo and signature again in Settings.
6. In the new project's dashboard, set **Auth → disable sign-ups** and **API → max rows = 100000**.
7. Point the app at the new project by updating `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel, then redeploy.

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
