$ErrorActionPreference = "Stop"

$src = Join-Path $PSScriptRoot "..\build\ae-plugins\AnimationDesk.aex"
$dst = "C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex"

if (!(Test-Path $src)) {
    Write-Host "Build nao encontrado: $src"
    Write-Host "Rode scripts\build-effect.bat primeiro."
    exit 1
}

$command = "Copy-Item -LiteralPath '$src' -Destination '$dst' -Force; if (Test-Path '$dst') { Write-Host 'AnimationDesk.aex instalado.' }"

Write-Host "Pedindo elevacao (UAC) para copiar o .aex..."
Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile", "-Command", $command
