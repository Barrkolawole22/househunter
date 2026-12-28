# GoodNeighbour: upload the code to GitHub (batch 22)
# Run in the househunter folder:   powershell -ExecutionPolicy Bypass -File .\push-to-github.ps1
# Safe to run again later to upload new changes.
# "Continue": git prints progress on stderr, which Windows PowerShell 5.1 would
# otherwise treat as a failure. Real failures are checked with $LASTEXITCODE.
$ErrorActionPreference = "Continue"
$repo = "https://github.com/Barrkolawole22/househunter.git"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Git isn't installed. Install it from https://git-scm.com/download/win, reopen PowerShell, and run this again." -ForegroundColor Red; exit 1
}
if (-not ((Test-Path .\frontend) -and (Test-Path .\backend))) {
  Write-Host "Run this from the househunter folder (the one with frontend and backend inside)." -ForegroundColor Red; exit 1
}

# One repo for the whole project. A frontend made with create-next-app has its own .git folder;
# that would upload frontend as an empty link, so it's renamed out of the way.
if (Test-Path .\frontend\.git) { Rename-Item .\frontend\.git ".git-old-frontend" ; Write-Host "Moved frontend\.git to frontend\.git-old-frontend (a separate repo inside would break the upload)." }
if (Test-Path .\backend\.git)  { Rename-Item .\backend\.git  ".git-old-backend"  ; Write-Host "Moved backend\.git to backend\.git-old-backend." }

if (-not (Test-Path .\.git)) { git init -b main | Out-Null; Write-Host "Started a git repository here." }
if (-not (git config user.name))  { $n = Read-Host "Your name for commits (e.g. Dave Okafor)"; git config user.name $n }
if (-not (git config user.email)) { $e = Read-Host "Your GitHub email"; git config user.email $e }

$remote = git remote 2>$null
if ($remote -notcontains "origin") { git remote add origin $repo } else { git remote set-url origin $repo }

git add -A

# Stop if anything secret is about to be uploaded.
$staged = git diff --cached --name-only
$badFiles = $staged | Where-Object { $_ -match '(^|/)\.env($|\.)' -and $_ -notmatch '\.env\.example$' -or $_ -match '(^|/)(uploads|backups)/' }
$secretHits = @()
foreach ($f in $staged) {
  if (-not (Test-Path $f) -or (Get-Item $f).Length -gt 2MB) { continue }
  if ($f -match '\.(png|jpe?g|gif|webp|ico|pdf|mp4|woff2?)$') { continue }
  $hit = Select-String -Path $f -Pattern 'sk_live_[A-Za-z0-9]{10,}|sk_test_[A-Za-z0-9]{10,}|xkeysib-[a-f0-9]{20,}|xsmtpsib-[a-f0-9]{20,}|mongodb(\+srv)?://[^:/\s]+:[^@\s]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----' -List -ErrorAction SilentlyContinue
  if ($hit) { $secretHits += "$f (line $($hit.LineNumber))" }
}
if ($badFiles -or $secretHits) {
  git reset -q
  Write-Host "`nSTOPPED: these look like secrets or private files, so nothing was uploaded:" -ForegroundColor Red
  $badFiles + $secretHits | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  Write-Host "Move the key into backend\.env (which is never uploaded) and run this again." -ForegroundColor Yellow
  exit 1
}

$count = ($staged | Measure-Object).Count
if ($count -eq 0) { Write-Host "No changes since the last upload."; }
else {
  git commit -q -m "GoodNeighbour $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
  Write-Host "Committed $count file(s)."
}

Write-Host "Uploading to $repo ..."
Write-Host "(The first time, a GitHub sign-in window opens. Sign in as Barrkolawole22.)"
git fetch origin 2>$null
$remoteHasMain = git ls-remote --heads origin main
if ($remoteHasMain -and -not (git merge-base HEAD origin/main 2>$null)) {
  # GitHub already has commits that aren't from this folder (e.g. a README made on github.com).
  Write-Host "GitHub already has other commits. Uploading to a new branch 'launch' instead of overwriting them." -ForegroundColor Yellow
  git push -u origin HEAD:launch
  if ($LASTEXITCODE -ne 0) { Write-Host "Upload failed (see the message above)." -ForegroundColor Red; exit 1 }
  Write-Host "Done. On GitHub, open a pull request from 'launch' into 'main', or tell Claude what's in main." -ForegroundColor Green
} else {
  git push -u origin HEAD:main
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Upload failed (see the message above). If it says 'rejected', someone changed main on GitHub: run  git pull --no-rebase origin main  then this script again." -ForegroundColor Red
    exit 1
  }
  Write-Host "Done: https://github.com/Barrkolawole22/househunter" -ForegroundColor Green
}
