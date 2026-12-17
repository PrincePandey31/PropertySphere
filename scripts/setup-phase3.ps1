. "$PSScriptRoot\common.ps1"
if (!(Test-Path -LiteralPath '.env')) { throw 'Complete Phase 1 and Phase 2 setup first.' }
Assert-PropertyDependency 'node.exe'
Assert-PropertyDependency 'npm.cmd'
Assert-PropertyDependency 'docker.exe'
Invoke-PropertyCommand 'docker.exe' @('compose','up','-d','--wait','--wait-timeout','120')
if (!(Test-Path -LiteralPath 'node_modules\.bin\prisma.cmd')) {
    Invoke-PropertyCommand 'npm.cmd' @('ci','--no-audit','--no-fund')
}
Invoke-PropertyCommand 'npm.cmd' @('run','db:generate')
Invoke-PropertyCommand 'npm.cmd' @('run','db:migrate')
Invoke-PropertyCommand 'node.exe' @('--import','tsx','apps/backend/prisma/seed-phase3.ts')
Write-Host 'Phase 3 migration complete. Existing demo passwords and sessions preserved.'
