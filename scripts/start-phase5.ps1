param([switch]$Native)
. "$PSScriptRoot\common.ps1"
if ($Native) {
    Invoke-PropertyCommand 'docker.exe' @('compose','up','-d','--wait','postgres','redis')
    foreach ($Command in @(
      'npm.cmd run dev:api',
      'npm.cmd run dev:web',
      'node.exe --env-file=.env services/integration-sandbox/server.mjs',
      'node.exe --import tsx apps/backend/src/worker.ts',
      '& .\scripts\start-analytics.ps1'
    )) {
        Start-Process powershell.exe -WorkingDirectory $ProjectRoot -ArgumentList '-NoExit','-Command',$Command
    }
} else {
    Invoke-PropertyCommand 'docker.exe' @('compose','-f','compose.yaml','-f','compose.phase5.yaml','up','-d','--wait','--wait-timeout','180','--build')
}
Write-Host 'Website: http://127.0.0.1:3086'
Write-Host 'API documentation: http://127.0.0.1:5286/docs/'
