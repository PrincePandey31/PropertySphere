. "$PSScriptRoot\common.ps1"
$Checks = @(
    @{ Name = 'API health'; Uri = 'http://127.0.0.1:5286/health'; Expected = 'ok' },
    @{ Name = 'API readiness'; Uri = 'http://127.0.0.1:5286/ready'; Expected = 'ready' },
    @{ Name = 'Analytics health'; Uri = 'http://127.0.0.1:8286/health'; Expected = 'ok' },
    @{ Name = 'Analytics readiness'; Uri = 'http://127.0.0.1:8286/ready'; Expected = 'ready' }
)
foreach ($Check in $Checks) {
    $Response = Invoke-RestMethod -Uri $Check.Uri -TimeoutSec 5
    if ($Response.status -ne $Check.Expected) { throw "$($Check.Name) failed." }
    Write-Host "PASS $($Check.Name)"
}
$Page = Invoke-WebRequest -Uri 'http://127.0.0.1:3086' -UseBasicParsing -TimeoutSec 30
if ($Page.StatusCode -ne 200 -or $Page.Content -notmatch 'PropertySphere') {
    throw 'Frontend failed.'
}
Write-Host 'PASS frontend'
Invoke-PropertyCommand 'docker.exe' @('compose', 'ps')
Write-Host 'All Phase 1 service probes passed.'
