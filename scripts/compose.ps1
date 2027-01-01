$ErrorActionPreference = "Stop"

# A terminal opened before Docker Desktop was installed can have a stale PATH.
if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
    $env:Path += ";" + [Environment]::GetEnvironmentVariable("Path", "Machine")
    $env:Path += ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

docker.exe compose --project-directory "$PSScriptRoot/.." @args
exit $LASTEXITCODE
