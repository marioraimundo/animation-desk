$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$npm = (Get-Command npm.cmd).Source
$electron = Join-Path $root "node_modules\.bin\electron.cmd"
$resultsDir = Join-Path $env:USERPROFILE "Documents\AnimationDesk"
$projectSource = Join-Path $resultsDir "project"
$mainProject = Join-Path $env:TEMP "animationdesk-test-project-main"
$compProject = Join-Path $env:TEMP "animationdesk-test-project-comp"
$newProjectDir = Join-Path $env:TEMP "animationdesk-new-project-test"
$persistDir = Join-Path $env:TEMP "animationdesk-persist-test"

Push-Location $root
try {
    if (-not (Test-Path $electron)) {
        throw "Electron não encontrado em $electron. Rode 'npm ci' primeiro."
    }
    if (-not (Test-Path (Join-Path $projectSource "project.tsv"))) {
        throw "Projeto de teste ausente em $projectSource."
    }

    Write-Host "== build:ui =="
    & $npm run build:ui
    if ($LASTEXITCODE -ne 0) { throw "build:ui falhou." }

    function Reset-Copy($destination) {
        if (Test-Path $destination) { Remove-Item $destination -Recurse -Force }
        New-Item -ItemType Directory -Force $destination | Out-Null
        Copy-Item (Join-Path $projectSource "*") $destination -Recurse -Force
    }

    Write-Host "== preparando cópias isoladas do projeto =="
    Reset-Copy $mainProject
    Reset-Copy $compProject
    if (Test-Path $persistDir) { Remove-Item $persistDir -Recurse -Force }
    New-Item -ItemType Directory -Force $persistDir | Out-Null
    if (Test-Path $newProjectDir) { Remove-Item $newProjectDir -Recurse -Force }
    New-Item -ItemType Directory -Force $newProjectDir | Out-Null
    [System.IO.File]::WriteAllText(
        (Join-Path $newProjectDir "comp.json"),
        "{`r`n  `"width`": 1920,`r`n  `"height`": 1080,`r`n  `"fps`": 30,`r`n  `"durationFrames`": 90`r`n}`r`n",
        (New-Object System.Text.UTF8Encoding($false))
    )

    $tests = @(
        @{ Flag = "--test-layout"; File = "test-layout-result.json"; Project = $null },
        @{ Flag = "--test-modifiers"; File = "test-modifiers-result.json"; Project = $null },
        @{ Flag = "--test-xsheet"; File = "test-xsheet-result.json"; Project = $null },
        @{ Flag = "--test-paint"; File = "test-paint-result.json"; Project = $null },
        @{ Flag = "--test-vertex"; File = "test-vertex-result.json"; Project = $null },
        @{ Flag = "--test-new-project"; File = "test-new-project-result.json"; Project = $newProjectDir },
        @{ Flag = "--test-preview"; File = "test-preview-result.json"; Project = $null },
        @{ Flag = "--test"; File = "test-result.json"; Project = $mainProject },
        @{ Flag = "--test-comp"; File = "test-comp-result.json"; Project = $compProject },
        @{ Flag = "--test-persist"; File = "test-persist-result.json"; Project = $persistDir }
    )

    foreach ($test in $tests) {
        $resultPath = if ($test.Flag -eq "--test-persist") {
            Join-Path $persistDir $test.File
        } else {
            Join-Path $resultsDir $test.File
        }
        Remove-Item $resultPath -Force -ErrorAction SilentlyContinue
    }

    function Start-Test($test) {
        $arguments = @("app/main.js")
        if ($test.Project) { $arguments += $test.Project }
        $arguments += $test.Flag
        return Start-Process -FilePath $electron -ArgumentList $arguments `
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

    Write-Host "== todos os testes em paralelo =="
    $running = @()
    foreach ($test in $tests) {
        $proc = Start-Test $test
        $running += [PSCustomObject]@{ Test = $test; Process = $proc }
    }

    $rows = @()
    $failures = 0
    foreach ($entry in $running) {
        Wait-Process -Id $entry.Process.Id -Timeout 360 -ErrorAction SilentlyContinue
        $path = if ($entry.Test.Flag -eq "--test-persist") {
            Join-Path $persistDir $entry.Test.File
        } else {
            Join-Path $resultsDir $entry.Test.File
        }
        $data = Read-Result $path
        $ok = Result-Ok $data
        if (-not $ok) { $failures++ }
        $rows += [PSCustomObject]@{
            Test = $entry.Test.Flag
            Exit = $entry.Process.ExitCode
            Ok = $ok
        }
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
