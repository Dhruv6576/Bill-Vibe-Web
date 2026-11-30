# BillVibe backup and restore

The database is backed up three ways:

1. **Nightly encrypted dump.** The GitHub Action `.github/workflows/backup.yml` runs at 02:00 IST and keeps 30 days of backups as workflow artifacts.
2. **Manual Excel export.** In the app, go to Settings → Download full backup. It contains every table, including deleted rows and the audit log.
3. **Inside the database.** Nothing is ever hard-deleted. Every change is recorded in `audit_log`, with the old and new values.

## One-time setup

1. Install `age` (https://github.com/FiloSottile/age/releases). Then run:
   ```
   age-keygen -o billvibe-backup-key.txt
   ```
   This prints a public key that starts with `age1…`.
2. **Keep `billvibe-backup-key.txt` offline**, in two places: for example a USB drive and a printed copy. Without it, no backup can be opened. Never commit it and never upload it.
3. In GitHub, go to repo → Settings → Secrets and variables → Actions, and add two secrets:
   - `AGE_PUBLIC_KEY`: the `age1…` public key.
   - `SUPABASE_DB_URL`: the **Session pooler** connection string, with your database password filled in. Find it in Supabase dashboard → Connect.
4. Go to Actions → "Nightly database backup" → Run workflow. It should finish green and leave an artifact larger than 10 KB.

## Restore (into a new Supabase project)

1. Create a new Supabase project in the Mumbai region, and copy its Session pooler connection string as `$TARGET`.
2. Download the artifact you want from GitHub Actions and unzip it.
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
