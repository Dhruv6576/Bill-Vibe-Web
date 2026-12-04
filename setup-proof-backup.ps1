# One-time setup so the nightly backup also copies proof photos to Google Drive.
# Run in PowerShell from this folder:   powershell -ExecutionPolicy Bypass -File .\setup-proof-backup.ps1
# First, in the Supabase dashboard: project Bill-Web -> Project Settings -> Storage -> S3 Connection ->
# "New access key" (name it "Munim backup") -> keep the Access key ID and Secret access key on screen.
# Both are typed into hidden prompts here. They are never saved to a file or shown on screen.

$repo = 'Dhruv6576/Bill-Vibe-Web'
$ErrorActionPreference = 'Stop'

$id = Read-Host 'Access key ID (stays hidden)' -AsSecureString
$secret = Read-Host 'Secret access key (stays hidden)' -AsSecureString
$plain = { param($s) [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)) }
gh secret set SUPABASE_S3_KEY_ID --repo $repo --body (& $plain $id)
gh secret set SUPABASE_S3_SECRET --repo $repo --body (& $plain $secret)
Write-Host 'Saved in GitHub (hidden).' -ForegroundColor Green

gh workflow run backup.yml --repo $repo
Write-Host 'Backup started. In about 2 minutes, check Google Drive -> "Munim backups" -> "Proofs".' -ForegroundColor Green
