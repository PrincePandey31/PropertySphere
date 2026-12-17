. "$PSScriptRoot\common.ps1"
Invoke-PropertyCommand 'docker.exe' @('compose', 'up', '-d', '--wait', '--wait-timeout', '120')
foreach ($Script in @('start-api.ps1', 'start-web.ps1', 'start-analytics.ps1')) {
    $Path = Join-Path $PSScriptRoot $Script
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $Path + '"')) -WorkingDirectory $ProjectRoot
}
Write-Host 'Started three local service windows. Wait for their startup messages, then run scripts\verify-phase1.ps1.'
