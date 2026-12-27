# ORBIS AI - lance l'application sur http://127.0.0.1:8000
$ErrorActionPreference = 'Stop'
$ici = $PSScriptRoot
$venv = Join-Path $env:LOCALAPPDATA 'ORBIS-AI\venv'      # hors de OneDrive
$python = Join-Path $venv 'Scripts\python.exe'

if (-not (Test-Path $python)) {
    Write-Host 'Premier lancement : creation de l''environnement Python...'
    python -m venv $venv
    if ($LASTEXITCODE -ne 0) { throw 'Creation de l''environnement impossible.' }
}
& $python -m pip install --quiet --disable-pip-version-check -r (Join-Path $ici 'backend\requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Installation des dependances impossible. Verifiez Internet.' }

& $python -c "import fastapi, uvicorn, httpx"
if ($LASTEXITCODE -ne 0) { throw 'Une bibliotheque ne se charge pas. Lisez le message ci-dessus.' }

Write-Host ''
Write-Host 'ORBIS AI : http://127.0.0.1:8000' -ForegroundColor Green
Write-Host 'Gardez cette fenetre ouverte. Ctrl+C pour arreter.'
Start-Job { Start-Sleep 3; Start-Process 'http://127.0.0.1:8000' } | Out-Null
Set-Location (Join-Path $ici 'backend')
& $python -m uvicorn app:app --host 127.0.0.1 --port 8000
