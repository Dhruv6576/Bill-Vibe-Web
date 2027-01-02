#!/usr/bin/env bash
# Adds one row to backup_run (shown on the admin site). Needs SUPABASE_DB_URL, OK (true/false) and a working rclone remote "gdrive".
set -uo pipefail
PSQL=${PSQL:-/usr/lib/postgresql/17/bin/psql}
account='' folder=''
if [ "$OK" = true ]; then
  folder=$(rclone lsjson gdrive: --dirs-only 2>/dev/null | jq -r 'map(select(.Name == "Munim backups"))[0].ID // ""')
  token=$(rclone config dump 2>/dev/null | jq -r '.gdrive.token | fromjson | .access_token')
  account=$(printf 'header = "Authorization: Bearer %s"\n' "$token" | curl -sf -m 20 -K - 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)' | jq -r '.user.emailAddress // ""')
fi
$PSQL "$SUPABASE_DB_URL" -q -v ON_ERROR_STOP=1 -v ok="$OK" -v account="$account" -v folder="$folder" <<'SQL'
insert into backup_run (ok, account, folder_id) values (:'ok'::boolean, nullif(:'account', ''), nullif(:'folder', ''));
SQL
