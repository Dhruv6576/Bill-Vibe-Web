# One-time setup for the nightly Google Drive backup.
# Run in PowerShell from this folder:   powershell -ExecutionPolicy Bypass -File .\setup-backup.ps1
# The database password is typed into a hidden prompt. It is never saved to a file or shown on screen.

$repo = 'Dhruv6576/Bill-Vibe-Web'
$ErrorActionPreference = 'Stop'

Write-Host ''
Write-Host 'Step 1 of 3: connect the Google Drive' -ForegroundColor Yellow
Write-Host 'A browser will open. Sign in with the Google account that keeps the backups and press Allow.'
# Own Google client only (docs/RESTORE.md, "Own Google sign-in key"). rclone's shared client is not used.
do { $clientId = (Read-Host 'Google Client ID (ends with .apps.googleusercontent.com)').Trim() }
until ($clientId -like '*.apps.googleusercontent.com')
$sec = Read-Host 'Google Client secret (stays hidden)' -AsSecureString
$clientSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
Read-Host 'Press Enter to open the browser'
rclone config create gdrive drive scope=drive.file client_id=$clientId client_secret=$clientSecret
$clientSecret = $null
Get-Content "$env:APPDATA\rclone\rclone.conf" -Raw | gh secret set RCLONE_CONFIG --repo $repo
Write-Host 'Drive connected.' -ForegroundColor Green

Write-Host ''
Write-Host 'Step 2 of 3: the database password' -ForegroundColor Yellow
Write-Host 'If you do not know it: Supabase dashboard -> project Bill-Web -> Project Settings -> Database ->'
Write-Host 'Reset database password -> Generate a password -> copy it -> Reset password.'
$secure = Read-Host 'Paste the database password (it stays hidden; press Enter to keep the saved one)' -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if ($plain) {
  $encoded = [Uri]::EscapeDataString($plain)
  $url = "postgresql://postgres.nemhytrukslnfkcvxqdk:$encoded@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
  gh secret set SUPABASE_DB_URL --repo $repo --body $url
  $plain = $null; $encoded = $null; $url = $null
  Write-Host 'Database password saved in GitHub (hidden).' -ForegroundColor Green
} else {
  Write-Host 'Kept the saved database password.' -ForegroundColor Green
}

Write-Host ''
Write-Host 'Step 3 of 3: first backup' -ForegroundColor Yellow
gh workflow run backup.yml --repo $repo
Write-Host 'Started. In about 2 minutes, check Google Drive -> "Munim backups" -> "daily".' -ForegroundColor Green
Write-Host 'Or watch it here:  gh run watch --repo Dhruv6576/Bill-Vibe-Web'
