. "$PSScriptRoot\common.ps1"
if (!(Test-Path '.env')) { throw 'Run Phase 4 setup first.' }
Assert-PropertyDependency 'docker.exe'
Assert-PropertyDependency 'npm.cmd'
Assert-PropertyDependency 'node.exe'
function Read-Setting($Name) {
    $Line = Get-Content '.env' | Where-Object { $_ -match "^$Name=" } | Select-Object -Last 1
    if ($Line) { return ($Line -split '=',2)[1] }
    return ''
}
function Set-NewSetting($Name,$Value) {
    if (!(Read-Setting $Name)) { Add-Content -Encoding UTF8 '.env' "$Name=$Value" }
}
$Db = Read-Setting 'DATABASE_URL'
if (!$Db) { throw 'DATABASE_URL missing from .env' }
$DockerDb = node.exe -e "const u=new URL(process.argv[1]);u.hostname='postgres';u.port='5432';console.log(u.href)" $Db
if ($LASTEXITCODE -ne 0) { throw 'Could not derive Docker database URL' }
foreach ($Name in @('SANDBOX_INTERNAL_SECRET','SANDBOX_WEBHOOK_SECRET')) {
    if (!(Read-Setting $Name)) {
        $Secret = node.exe -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
        if ($LASTEXITCODE -ne 0) { throw 'Could not generate sandbox secret' }
        Set-NewSetting $Name $Secret
    }
    if ((Read-Setting $Name).Length -lt 32 -or (Read-Setting $Name) -like 'replace_*') { throw "$Name must be a private random secret (at least 32 characters)." }
}
Set-NewSetting 'SANDBOX_ENABLED' 'true'
Set-NewSetting 'DOCUMENT_STORAGE' 'local'
Set-NewSetting 'DOCKER_DATABASE_URL' $DockerDb
Invoke-PropertyCommand 'docker.exe' @('compose','up','-d','--wait','--wait-timeout','120','postgres','redis')
Invoke-PropertyCommand 'npm.cmd' @('ci','--no-audit','--no-fund')
Invoke-PropertyCommand 'npm.cmd' @('run','db:generate')
Invoke-PropertyCommand 'npm.cmd' @('run','db:migrate')
Invoke-PropertyCommand 'npm.cmd' @('run','typecheck')
Write-Host 'Phase 5 configured. Existing accounts and data preserved.'
