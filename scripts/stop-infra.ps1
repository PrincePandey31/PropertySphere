. "$PSScriptRoot\common.ps1"
# Leaves PostgreSQL and Redis data intact.
Invoke-PropertyCommand 'docker.exe' @('compose', 'stop')
