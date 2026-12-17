. "$PSScriptRoot\common.ps1"
if (!(Test-Path .env)) { throw 'Run setup-phase1.ps1 first.' }
Invoke-PropertyCommand 'docker.exe' @('compose','up','-d','--wait','--wait-timeout','120')
Invoke-PropertyCommand 'npm.cmd' @('ci','--no-audit','--no-fund')
Invoke-PropertyCommand 'npm.cmd' @('run','db:generate')
Invoke-PropertyCommand 'npm.cmd' @('run','db:migrate')
Invoke-PropertyCommand 'npm.cmd' @('run','db:seed')
$Secret = Read-Host 'New shared local demo password (12-128 characters)' -AsSecureString
try {
    $env:PROPERTY_DEMO_PASSWORD = [Net.NetworkCredential]::new('', $Secret).Password
    Invoke-PropertyCommand 'node.exe' @('--import','tsx','apps/backend/prisma/enroll.ts')
} finally {
    Remove-Item Env:PROPERTY_DEMO_PASSWORD -ErrorAction SilentlyContinue
    $Secret.Dispose()
}
