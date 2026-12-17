. "$PSScriptRoot\common.ps1"

Assert-PropertyDependency 'node.exe'
Assert-PropertyDependency 'npm.cmd'
Assert-PropertyDependency 'docker.exe'
Assert-PropertyDependency 'git.exe'
$NodeVersion = & node.exe -p 'process.versions.node'
if ($LASTEXITCODE -ne 0 -or [version]$NodeVersion -lt [version]'22.12.0') {
    throw 'Node.js 22.12 or later is required.'
}
Write-Host "Node.js $NodeVersion"
Invoke-PropertyCommand 'docker.exe' @('compose', 'version')
Invoke-PropertyCommand 'docker.exe' @('info', '--format', '{{.ServerVersion}}')

if (-not (Test-Path -LiteralPath '.env')) {
    $Bytes = New-Object byte[] 32
    $Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
    $Password = [BitConverter]::ToString($Bytes).Replace('-', '').ToLowerInvariant()
    $Template = Get-Content -LiteralPath '.env.example' -Raw
    $Content = $Template.Replace('replace_with_random_hex', $Password)
    [IO.File]::WriteAllText((Join-Path $ProjectRoot '.env'), $Content, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host 'Created .env with a random local database password.'
} else {
    Write-Host 'Existing .env preserved.'
    if ((Get-Content -LiteralPath '.env' -Raw).Contains('replace_with_random_hex')) {
        throw 'Existing .env still contains a placeholder password. Set matching POSTGRES_PASSWORD and DATABASE_URL before retrying.'
    }
}

$VenvPython = Join-Path $ProjectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $VenvPython)) {
    $Created = $false
    if (Get-Command py.exe -ErrorAction SilentlyContinue) {
        & py.exe -3.12 -c 'import sys; print(sys.version.split()[0])' 2>$null
        if ($LASTEXITCODE -eq 0) {
            Invoke-PropertyCommand 'py.exe' @('-3.12', '-m', 'venv', '.venv')
            $Created = $true
        }
    }
    if (-not $Created) {
        Assert-PropertyDependency 'python.exe'
        & python.exe -c 'import sys; assert (3,11) <= sys.version_info[:2] <= (3,13), "Use Python 3.11-3.13 (3.12 recommended)"'
        if ($LASTEXITCODE -ne 0) { throw 'Supported Python interpreter missing.' }
        Invoke-PropertyCommand 'python.exe' @('-m', 'venv', '.venv')
    }
}
$Python = Get-PropertyPython
Invoke-PropertyCommand $Python @('-m', 'pip', 'install', '-r', 'services\property-analytics\requirements.txt')

# Database and Redis volumes are persistent and bound to loopback.
Invoke-PropertyCommand 'docker.exe' @('compose', 'up', '-d', '--wait', '--wait-timeout', '120')
Invoke-PropertyCommand 'npm.cmd' @('ci', '--no-audit', '--no-fund')
Invoke-PropertyCommand 'npm.cmd' @('run', 'db:generate')
Invoke-PropertyCommand 'npm.cmd' @('run', 'db:migrate')
Invoke-PropertyCommand 'npm.cmd' @('run', 'db:seed')
Invoke-PropertyCommand 'docker.exe' @('compose', 'ps')
Write-Host 'Phase 1 setup complete. Run scripts\test-phase1.ps1.'
