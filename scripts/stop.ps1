$ErrorActionPreference = "Stop"
& "$PSScriptRoot/compose.ps1" down
exit $LASTEXITCODE
