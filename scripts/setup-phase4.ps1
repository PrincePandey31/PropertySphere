. "$PSScriptRoot\common.ps1"
if (!(Test-Path '.env')) {throw 'Phase 3 setup required'}
Invoke-PropertyCommand 'docker.exe' @('compose','up','-d','--wait','--wait-timeout','120')
if (!(Test-Path 'node_modules\.bin\next.cmd')) {Invoke-PropertyCommand 'npm.cmd' @('ci','--no-audit','--no-fund')}
Invoke-PropertyCommand 'npm.cmd' @('run','db:generate')
Invoke-PropertyCommand 'npm.cmd' @('run','db:migrate')
Invoke-PropertyCommand 'npm.cmd' @('run','typecheck')
