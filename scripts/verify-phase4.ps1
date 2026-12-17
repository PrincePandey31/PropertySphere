. "$PSScriptRoot\common.ps1"
$Base = 'http://127.0.0.1:5286/api/v1'
$Api = Invoke-RestMethod -Uri $Base -TimeoutSec 10
if ($Api.phase -ne 4) { throw 'Expected Phase 4 API. Restart the PropertySphere backend.' }
foreach ($Role in @('owner','tenant')) {
    $Secret = Read-Host "Demo $Role password" -AsSecureString
    $Headers = $null
    try {
        $Body = @{email="$Role@propertysphere.example"; password=[Net.NetworkCredential]::new('', $Secret).Password} | ConvertTo-Json
        $Login = Invoke-RestMethod -Uri "$Base/auth/login" -Method Post -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($Body)) -TimeoutSec 10
        $Headers = @{Authorization="Bearer $($Login.accessToken)"}
        $Identity = Invoke-RestMethod -Uri "$Base/auth/me" -Headers $Headers
        if ($Identity.role -ne $Role.ToUpperInvariant()) { throw "Unexpected role for $Role" }
        $Endpoints = @('leases','rent','deposits','maintenance','renewals','payments')
        if ($Role -eq 'owner') { $Endpoints += @('analytics','search','properties','inquiries','visits','applications') }
        foreach ($Endpoint in $Endpoints) {
            $Rows = @(Invoke-RestMethod -Uri "$Base/$Endpoint" -Headers $Headers -TimeoutSec 10)
            Write-Host "PASS $Role GET /$Endpoint"
        }
    } finally {
        if ($Headers) { Invoke-RestMethod -Method Post -Uri "$Base/auth/logout" -Headers $Headers | Out-Null }
        $Secret.Dispose()
        $Body = $Login = $Headers = $null
    }
}
Write-Host 'Phase 4 live API checks passed. Full workflow tests: scripts\test-phase4.ps1.'
Invoke-PropertyCommand 'powershell.exe' @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $PSScriptRoot 'verify-phase1.ps1'))
