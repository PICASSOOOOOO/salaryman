# One-line owner setup for the desktop release signing key (ML-DSA-65, post-quantum).
# Run in PowerShell:  irm https://raw.githubusercontent.com/PICASSOOOOOO/salaryman/ptu/scripts/desktop-release/setup-key.ps1 | iex
# The secret key is generated on this computer, piped straight into the GitHub secret, and deleted. Nobody sees it.
& {
$ErrorActionPreference = 'Continue'
function Step($t) { Write-Host "`n>> $t" -ForegroundColor Cyan }
$u = [Environment]::GetEnvironmentVariable('Path','User')
if ($u -notlike '*\.local\bin*') { [Environment]::SetEnvironmentVariable('Path', "$u;$HOME\.local\bin", 'User') }
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
foreach ($c in 'node','npm.cmd','gh') { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Write-Host "$c is not installed or not found. Close PowerShell, open a new one, and run this line again." -ForegroundColor Red; return } }
Step 'Checking GitHub sign-in'
& { $ErrorActionPreference = "SilentlyContinue"; gh auth status 2>&1 | Out-Null }
if ($LASTEXITCODE) { Write-Host 'A browser will open: sign in and type the code shown here.' -ForegroundColor Yellow; gh auth login -h github.com -w -p https; if ($LASTEXITCODE) { throw 'GitHub sign-in did not finish' } }
$d = Join-Path $env:TEMP ('pqkey' + (Get-Random)); New-Item -ItemType Directory $d | Out-Null; Push-Location $d
try {
  Step 'Installing the post-quantum library (about 30 seconds)'
  npm.cmd init -y *> $null; npm.cmd i @noble/post-quantum@0.5.4 --silent --no-audit --no-fund
  Step 'Generating the key pair'
  'import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js"; import { writeFileSync } from "node:fs"; const k = ml_dsa65.keygen(); writeFileSync("pub.txt", Buffer.from(k.publicKey).toString("base64") + "\n"); writeFileSync("sec.txt", Buffer.from(k.secretKey).toString("base64"));' | Set-Content gen.mjs
  node gen.mjs; if (-not (Test-Path sec.txt)) { throw 'Key not generated' }
  Step 'Saving the secret key to GitHub (never shown)'
  Get-Content sec.txt -Raw | gh secret set DESKTOP_RELEASE_SIGNING_KEY -R PICASSOOOOOO/salaryman
  if ($LASTEXITCODE) { throw 'Could not save the GitHub secret' }
  Step 'Publishing the public key to ptu'
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$d\pub.txt"))
  gh api -X PUT repos/PICASSOOOOOO/salaryman/contents/security/desktop-release-mldsa65.pub -f message='Add desktop release public key (ML-DSA-65)' -f content=$b64 -f branch=ptu | Out-Null
  if ($LASTEXITCODE) { throw 'Could not publish the public key' }
  Write-Host "`nDONE: secret in GitHub, public key on ptu, local copies deleted." -ForegroundColor Green
} catch { Write-Host "`nSTOPPED: $_" -ForegroundColor Red }
finally { Pop-Location; Remove-Item -Recurse -Force $d -ErrorAction SilentlyContinue }
}
