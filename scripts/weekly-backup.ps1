param([switch]$Configure,[switch]$InstallActivity)
$ErrorActionPreference='Stop'
$private=Join-Path $HOME 'EngHub-private'
$secret=Join-Path $env:LOCALAPPDATA 'EngHub\db-password.dpapi'
$env:PGHOST='aws-1-ap-southeast-2.pooler.supabase.com'
$env:PGPORT='5432'
$env:PGUSER='postgres.rgnxvbioukvckzzvudgi'
$env:PGDATABASE='postgres'
$env:PGSSLROOTCERT=Join-Path $private 'prod-ca-2021.crt'
if(!(Test-Path -LiteralPath $env:PGSSLROOTCERT)){throw 'Missing Supabase root certificate'}
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
if($Configure -or $InstallActivity){
  $bin='D:\laragon\bin\postgresql\postgresql-17.0-1\bin'
  $env:PGSSLMODE='verify-full'
  $env:PGCONNECT_TIMEOUT='15'
  if($Configure){
  $password=Read-Host 'Database password for encrypted storage under this Windows account' -AsSecureString
  if(!$password.Length){throw 'No password entered'}
  try{
    $env:PGPASSWORD=([PSCredential]::new($env:PGUSER,$password)).GetNetworkCredential().Password
    & "$bin\psql.exe" -X -w -v ON_ERROR_STOP=1 -c 'select 1'
    if($LASTEXITCODE -ne 0){throw 'Login failed. No password saved.'}
  }finally{Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue}
  New-Item -ItemType Directory -Path (Split-Path $secret -Parent) -Force | Out-Null
  ConvertFrom-SecureString -SecureString $password | Set-Content -LiteralPath $secret -Encoding ASCII
  }
  if($InstallActivity){
    try{
      if($Configure){$env:PGPASSWORD=([PSCredential]::new($env:PGUSER,$password)).GetNetworkCredential().Password}
      & "$bin\psql.exe" -X -v ON_ERROR_STOP=1 -f 'supabase/migrations/20261216093000_admin_activity.sql'
      if($LASTEXITCODE -ne 0){throw 'Activity migration failed'}
    }finally{Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue}
    if(!$Configure){return}
  }
}
if(!(Test-Path -LiteralPath $secret)){throw 'Run weekly-backup.ps1 -Configure in your Windows account first'}
try {
  $secure=Get-Content -LiteralPath $secret -Raw | ForEach-Object {ConvertTo-SecureString -String $_.Trim()}
  $env:PGPASSWORD=([PSCredential]::new($env:PGUSER,$secure)).GetNetworkCredential().Password
  try{
    node scripts/backup-database.mjs create
    if($LASTEXITCODE -ne 0){throw 'Database backup failed'}
  }finally{Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue}
  node scripts/backup-files.mjs
  if($LASTEXITCODE -ne 0){throw 'File backup incomplete'}
  $status='Verified database archive and hosted files'
} catch {
  $status='Failed. Check the database password, certificate, network and disk space.'
  throw
} finally {
  $stamp=[DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(3)).ToString('yyyy-MM-dd HH:mm:ss')
  Add-Content -LiteralPath (Join-Path $private 'backup.log') -Value "$stamp Karbala | $status"
}
