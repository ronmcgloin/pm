$ErrorActionPreference = "Stop"
& "$PSScriptRoot/compose.ps1" up --build --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output "Kanban Studio is running at http://127.0.0.1:8000"
