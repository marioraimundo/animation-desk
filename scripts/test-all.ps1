$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$npm = (Get-Command npm.cmd).Source
$resultsDir = Join-Path $env:USERPROFILE "Documents\AnimationDesk"
$persistDir = Join-Path $env:TEMP "animationdesk-persist-test"

Push-Location $root
try {
    if (Get-Process AnimationDesk -ErrorAction SilentlyContinue) {
        Write-Warning "Feche o AnimationDesk antes de rodar os testes que salvam no projeto."
    }

    Write-Host "== build:ui =="
    & $npm run build:ui
    if ($LASTEXITCODE -ne 0) { throw "build:ui falhou." }

    $readOnly = @(
        @{ Flag = "--test-layout"; File = "test-layout-result.json" },
        @{ Flag = "--test-modifiers"; File = "test-modifiers-result.json" },
        @{ Flag = "--test-xsheet"; File = "test-xsheet-result.json" },
        @{ Flag = "--test-paint"; File = "test-paint-result.json" },
        @{ Flag = "--test-vertex"; File = "test-vertex-result.json" },
        @{ Flag = "--test-preview"; File = "test-preview-result.json" }
    )
    $sequential = @(
        @{ Flag = "--test"; File = "test-result.json" },
        @{ Flag = "--test-comp"; File = "test-comp-result.json" }
    )

    foreach ($item in $readOnly + $sequential) {
        Remove-Item (Join-Path $resultsDir $item.File) -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path $persistDir) { Remove-Item $persistDir -Recurse -Force }
    New-Item -ItemType Directory -Force $persistDir | Out-Null

    function Start-Test($flag) {
        return Start-Process -FilePath $npm -ArgumentList @("run", "app", "--", $flag) `
            -WorkingDirectory $root -PassThru -WindowStyle Hidden
    }

    function Read-Result($path) {
        if (-not (Test-Path $path)) { return $null }
        try { return Get-Content $path -Raw | ConvertFrom-Json } catch { return $null }
    }

    function Result-Ok($data) {
        if ($null -eq $data) { return $false }
        $names = $data.PSObject.Properties.Name
        if ($names -contains "ok") { return [bool]$data.ok }
        if ($names -contains "result" -and $null -ne $data.result) {
            $inner = $data.result.PSObject.Properties.Name
            if ($inner -contains "ok") { return [bool]$data.result.ok }
            if ($inner -contains "frames") { return ([int]$data.result.frames -gt 0) }
        }
        if ($names -contains "frames") { return ([int]$data.frames -gt 0) }
        return $false
    }

    $rows = @()
    $failures = 0

    Write-Host "== read-only em paralelo =="
    $running = @()
    foreach ($item in $readOnly) {
        $proc = Start-Test $item.Flag
        $running += [PSCustomObject]@{ Item = $item; Process = $proc }
    }
    foreach ($entry in $running) {
        Wait-Process -Id $entry.Process.Id -Timeout 300 -ErrorAction SilentlyContinue
        $path = Join-Path $resultsDir $entry.Item.File
        $data = Read-Result $path
        $ok = Result-Ok $data
        if (-not $ok) { $failures++ }
        $rows += [PSCustomObject]@{
            Test = $entry.Item.Flag
            Exit = $entry.Process.ExitCode
            Ok = $ok
        }
    }

    Write-Host "== testes que escrevem no projeto (sequencial) =="
    foreach ($item in $sequential) {
        $proc = Start-Test $item.Flag
        Wait-Process -Id $proc.Id -Timeout 300 -ErrorAction SilentlyContinue
        $path = Join-Path $resultsDir $item.File
        $data = Read-Result $path
        $ok = Result-Ok $data
        if (-not $ok) { $failures++ }
        $rows += [PSCustomObject]@{
            Test = $item.Flag
            Exit = $proc.ExitCode
            Ok = $ok
        }
    }

    Write-Host "== persist (temp project) =="
    $persistProc = Start-Process -FilePath $npm -ArgumentList @("run", "app", "--", $persistDir, "--test-persist") `
        -WorkingDirectory $root -PassThru -WindowStyle Hidden
    Wait-Process -Id $persistProc.Id -Timeout 300 -ErrorAction SilentlyContinue
    $persistData = Read-Result (Join-Path $persistDir "test-persist-result.json")
    $persistOk = Result-Ok $persistData
    if (-not $persistOk) { $failures++ }
    $rows += [PSCustomObject]@{
        Test = "--test-persist"
        Exit = $persistProc.ExitCode
        Ok = $persistOk
    }

    Write-Host ""
    $rows | Format-Table -AutoSize

    if ($failures -gt 0) {
        Write-Host "$failures teste(s) falharam." -ForegroundColor Red
        exit 1
    }
    Write-Host "Todos os testes passaram." -ForegroundColor Green
} finally {
    Pop-Location
}
