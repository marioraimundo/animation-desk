param(
    [int]$TimeoutHours = 12,
    [int]$PollSeconds = 10
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root "build\ae-plugins\AnimationDesk.aex"
$installed = "C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex"
$outDir = "C:\Users\mario\Documents\AnimationDesk"
$status = Join-Path $outDir "ae-install-watch.txt"
$result = Join-Path $outDir "ae-playback-validation.txt"

function Log([string]$msg) {
    $line = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg
    Add-Content -LiteralPath $status -Value $line -Encoding UTF8
}

Set-Content -LiteralPath $status -Value "watcher start $(Get-Date -Format s)" -Encoding UTF8
$buildHash = (Get-FileHash -LiteralPath $build -Algorithm SHA256).Hash
Log "build hash $buildHash"

$deadline = (Get-Date).AddHours($TimeoutHours)
$matched = $false
while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $installed) {
        try {
            $h = (Get-FileHash -LiteralPath $installed -Algorithm SHA256 -ErrorAction Stop).Hash
            if ($h -eq $buildHash) {
                $matched = $true
                break
            }
        } catch {}
    }
    Start-Sleep -Seconds $PollSeconds
}

if (-not $matched) {
    Log "timeout: o .aex instalado ainda nao confere com o build"
    exit 1
}

Log "hash confere; iniciando validacao no After Effects"

$wait = (Get-Date).AddMinutes(10)
while ((Get-Process AfterFX -ErrorAction SilentlyContinue) -and ((Get-Date) -lt $wait)) {
    Start-Sleep -Seconds 5
}
if (Get-Process AfterFX -ErrorAction SilentlyContinue) {
    Log "After Effects esta aberto; validacao abortada (feche o AE e rode ae-validate-playback.jsx)"
    exit 2
}

Remove-Item -LiteralPath $result -Force -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath $outDir -Filter "ae-playback-*.png" -ErrorAction SilentlyContinue | Remove-Item -Force

$ae = "C:\Program Files\Adobe\Adobe After Effects 2026\Support Files\AfterFX.exe"
$jsx = Join-Path $root "scripts\ae-validate-playback.jsx"
Start-Process -FilePath $ae -ArgumentList @("-r", $jsx)

$deadline = (Get-Date).AddMinutes(6)
while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $result) {
        $txt = Get-Content -LiteralPath $result -Raw
        if ($txt -match "DONE|ERROR") { break }
    }
    Start-Sleep -Seconds 2
}

if (-not (Test-Path -LiteralPath $result)) {
    Log "sem log de validacao"
    exit 3
}

Log "log da validacao:"
Get-Content -LiteralPath $result | ForEach-Object { Log "  $_" }

$frames = Get-ChildItem -LiteralPath $outDir -Filter "ae-playback-*.png" -ErrorAction SilentlyContinue | Sort-Object Name
$hashes = @()
foreach ($f in $frames) {
    $h = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    $hashes += $h
    Log ("frame {0} bytes={1} hash={2}" -f $f.Name, $f.Length, $h.Substring(0, 16))
}

$distinct = ($hashes | Sort-Object -Unique).Count
Log "hashes distintos: $distinct de $($frames.Count)"

if ($distinct -ge 3) {
    Log "PLAYBACK OK: o desenho muda por frame"
} else {
    Log "PLAYBACK FALHOU: frames iguais ou poucos frames distintos"
}
