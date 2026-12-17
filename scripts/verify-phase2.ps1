. "$PSScriptRoot\common.ps1"
$Base = 'http://127.0.0.1:5286/api/v1'
$Secret = Read-Host 'Demo password' -AsSecureString
try {
    $Body = @{ email='owner@propertysphere.example'; password=[Net.NetworkCredential]::new('', $Secret).Password } | ConvertTo-Json
    $Login = Invoke-RestMethod -Method Post -Uri "$Base/auth/login" -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($Body))
    $Headers = @{ Authorization = "Bearer $($Login.accessToken)" }
    Invoke-RestMethod -Uri "$Base/properties" -Headers $Headers | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri "$Base/auth/logout" -Headers $Headers
    Write-Host 'PASS owner sign-in, property list and logout'
} finally {
    $Secret.Dispose()
    $Body = $Login = $Headers = $null
}
