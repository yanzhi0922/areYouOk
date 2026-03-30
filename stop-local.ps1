$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$runDir = Join-Path $root '.run'

if (-not (Test-Path $runDir)) {
    Write-Host 'Run directory not found. Nothing to stop.'
    exit 0
}

Get-ChildItem -Path $runDir -Filter '*.pid' | ForEach-Object {
    $name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
    $pidValue = Get-Content $_.FullName -ErrorAction SilentlyContinue

    if (-not $pidValue) {
        Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue
        return
    }

    try {
        Stop-Process -Id $pidValue -Force -ErrorAction Stop
        Write-Host "$name stopped (PID: $pidValue)"
    } catch {
        Write-Host "$name not running (PID: $pidValue)"
    }

    Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue
}
