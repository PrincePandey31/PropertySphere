. "$PSScriptRoot\common.ps1"
$Python = Get-PropertyPython
New-Item -ItemType Directory -Path 'evidence' -Force | Out-Null
$Log = Join-Path $ProjectRoot ("evidence\phase1-tests-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
Start-Transcript -Path $Log
try {
    Invoke-PropertyCommand 'npm.cmd' @('run', 'typecheck')
    Invoke-PropertyCommand 'npm.cmd' @('test')
    Invoke-PropertyCommand 'npm.cmd' @('run', 'test:db')
    Push-Location 'services\property-analytics'
    try { Invoke-PropertyCommand $Python @('-m', 'pytest', '-q') } finally { Pop-Location }
    Write-Host 'Phase 1 automated tests passed.'
} finally {
    Stop-Transcript
}
Write-Host "Evidence saved to $Log"
