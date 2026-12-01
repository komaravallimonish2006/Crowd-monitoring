$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path (Join-Path $FrontendDir "dist\index.html"))) {
    Write-Host "Building frontend production bundle..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    npm run build
    Pop-Location
}

Write-Host "Starting CrowdGuard AI at http://127.0.0.1:8000 ..." -ForegroundColor Green
Push-Location $BackendDir
& $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000
Pop-Location
