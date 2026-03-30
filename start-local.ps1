$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$runDir = Join-Path $root '.run'

New-Item -ItemType Directory -Path $runDir -Force | Out-Null

function Ensure-Dependencies {
    param(
        [string]$WorkingDirectory
    )

    if (-not (Test-Path (Join-Path $WorkingDirectory 'node_modules'))) {
        Push-Location $WorkingDirectory
        try {
            npm install
        } finally {
            Pop-Location
        }
    }
}

function Start-ManagedProcess {
    param(
        [string]$Name,
        [string]$Command
    )

    $pidFile = Join-Path $runDir "$Name.pid"

    if (Test-Path $pidFile) {
        $existingPid = Get-Content $pidFile -ErrorAction SilentlyContinue
        if ($existingPid) {
            try {
                Get-Process -Id $existingPid -ErrorAction Stop | Out-Null
                Write-Host "$Name already running (PID: $existingPid)"
                return
            } catch {
                Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
            }
        }
    }

    $process = Start-Process `
        -FilePath 'powershell.exe' `
        -WindowStyle Minimized `
        -ArgumentList @('-NoExit', '-Command', $Command) `
        -PassThru

    Set-Content -Path $pidFile -Value $process.Id
    Write-Host "$Name started (PID: $($process.Id))"
}

Ensure-Dependencies -WorkingDirectory (Join-Path $root 'backend')
Ensure-Dependencies -WorkingDirectory (Join-Path $root 'frontend')

Push-Location (Join-Path $root 'backend')
try {
    node src/database/init.js
} finally {
    Pop-Location
}

Start-ManagedProcess `
    -Name 'backend' `
    -Command "Set-Location '$($root.Replace("'", "''"))\backend'; node src/index.js"

Start-Sleep -Seconds 2

Start-ManagedProcess `
    -Name 'frontend' `
    -Command "Set-Location '$($root.Replace("'", "''"))\frontend'; node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 3000"

Write-Host ''
Write-Host 'AreYouOk started:'
Write-Host '  Frontend: http://127.0.0.1:3000'
Write-Host '  Backend:  http://127.0.0.1:7965'
Write-Host "  Run dir:  $runDir"
