. "$PSScriptRoot\common.ps1"
$Python = Get-PropertyPython
Set-Location -LiteralPath (Join-Path $ProjectRoot 'services\property-analytics')
Invoke-PropertyCommand $Python @('-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '8286')
