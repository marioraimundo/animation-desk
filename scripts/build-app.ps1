param(
    [switch]$Install,
    [switch]$InstallCep
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$npm = (Get-Command npm.cmd).Source
$npx = (Get-Command npx.cmd).Source

Push-Location $root
try {
    if (-not (Test-Path "node_modules")) {
        throw "node_modules ausente. Rode 'npm ci' primeiro."
    }

    Write-Host "== build: UI + ABR =="
    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build falhou." }

    $buildSrc = Join-Path $root "app\build-src"
    if (Test-Path $buildSrc) { Remove-Item $buildSrc -Recurse -Force }
    New-Item -ItemType Directory -Force (Join-Path $buildSrc "app") | Out-Null
    New-Item -ItemType Directory -Force (Join-Path $buildSrc "spikes") | Out-Null

    Copy-Item "app\main.js", "app\abr-parser.cjs" (Join-Path $buildSrc "app") -Force
    Copy-Item "spikes\cep-canvas" (Join-Path $buildSrc "spikes") -Recurse -Force

    $pkg = "{`r`n  `"name`": `"animation-desk-app`",`r`n  `"version`": `"0.1.0`",`r`n  `"main`": `"app/main.js`"`r`n}`r`n"
    [System.IO.File]::WriteAllText(
        (Join-Path $buildSrc "package.json"),
        $pkg,
        (New-Object System.Text.UTF8Encoding($false))
    )

    Write-Host "== electron-packager =="
    & $npx electron-packager app/build-src AnimationDesk --platform=win32 --arch=x64 `
        --electron-version=45.4.1 --out=app/dist --overwrite
    if ($LASTEXITCODE -ne 0) { throw "electron-packager falhou." }

    $dist = Join-Path $root "app\dist\AnimationDesk-win32-x64"
    if (-not (Test-Path $dist)) { throw "Saída do packager não encontrada: $dist" }

    if ($Install) {
        $target = Join-Path $env:USERPROFILE "Documents\AnimationDesk"
        New-Item -ItemType Directory -Force $target | Out-Null
        Write-Host "== instalando em $target =="
        Copy-Item (Join-Path $dist "*") $target -Recurse -Force
    }

    if ($InstallCep) {
        Write-Host "== instalando extensão CEP =="
        & powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\install-cep.ps1"
        if ($LASTEXITCODE -ne 0) { throw "install-cep.ps1 falhou." }
    }

    Write-Host ""
    Write-Host "App empacotado: $dist"
    if ($Install) { Write-Host "Copiado para: $env:USERPROFILE\Documents\AnimationDesk" }
} finally {
    Pop-Location
}
