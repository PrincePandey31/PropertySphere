. "$PSScriptRoot\common.ps1"
$Python = Get-PropertyPython
Invoke-PropertyCommand 'npm.cmd' @('run','typecheck')
Invoke-PropertyCommand 'npm.cmd' @('test')
Invoke-PropertyCommand 'npm.cmd' @('run','test:db')
Push-Location 'services\property-analytics'
try { Invoke-PropertyCommand $Python @('-m','pytest','-q') } finally { Pop-Location }
Invoke-PropertyCommand 'npm.cmd' @('run','build')
Invoke-PropertyCommand 'docker.exe' @('compose','-f','compose.yaml','-f','compose.phase5.yaml','config','--quiet')
