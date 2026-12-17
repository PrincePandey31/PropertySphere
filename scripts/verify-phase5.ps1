. "$PSScriptRoot\common.ps1"
$Ready = Invoke-RestMethod 'http://127.0.0.1:5286/ready'
if ($Ready.status -ne 'ready') { throw 'API not ready' }
$Root = Invoke-RestMethod 'http://127.0.0.1:5286/api/v1'
if ($Root.phase -ne 5) { throw 'Wrong API version' }
$Spec = Invoke-RestMethod 'http://127.0.0.1:5286/openapi.json'
if ($Spec.info.version -ne '0.5.0') { throw 'OpenAPI version mismatch' }
$Web = Invoke-WebRequest 'http://127.0.0.1:3086' -UseBasicParsing
if ($Web.StatusCode -ne 200) { throw 'Web unavailable' }
Write-Host 'PASS: API ready, Phase 5, OpenAPI document and website.'
