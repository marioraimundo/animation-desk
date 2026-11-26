# Installs the Animation Desk CEP extension (single panel; no admin rights needed).
# Usage: powershell -ExecutionPolicy Bypass -File scripts\install-cep.ps1

$ErrorActionPreference = "Stop"

$source = Join-Path $PSScriptRoot "..\spikes\cep-canvas"
$source = (Resolve-Path $source).Path

$targetRoot = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$target = Join-Path $targetRoot "AnimationDesk"

if (-not (Test-Path $source)) {
    throw "CEP source not found: $source"
}

New-Item -ItemType Directory -Force -Path $targetRoot | Out-Null

# Remove older/duplicated extensions so only one Animation Desk panel remains.
foreach ($old in "AnimationDeskBridge", "com.animationdesk.spike") {
    $path = Join-Path $targetRoot $old
    if (Test-Path $path) {
        Remove-Item -Recurse -Force $path
        Write-Host "Removido: $path"
    }
}

if (Test-Path $target) {
    Remove-Item -Recurse -Force $target
}
Copy-Item -Recurse -Force $source $target

# Allow unsigned extensions (PlayerDebugMode) for every CEP version AE may use.
$versions = 9..14
foreach ($v in $versions) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $key)) {
        New-Item -Path $key -Force | Out-Null
    }
    New-ItemProperty -Path $key -Name "PlayerDebugMode" -Value "1" -PropertyType String -Force | Out-Null
}

Write-Host "CEP instalado em: $target"
Write-Host "PlayerDebugMode ativado para CSXS 9-14."
Write-Host ""
Write-Host "No After Effects: Window > Extensions > Animation Desk."
