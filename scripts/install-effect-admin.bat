@echo off
rem Instala o AnimationDesk.aex em MediaCore.
rem Clique com o botao direito neste arquivo > "Executar como administrador".
setlocal
set "SRC=%~dp0..\build\ae-plugins\AnimationDesk.aex"
set "DST=C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex"

if not exist "%SRC%" (
    echo FALHA: build nao encontrado em "%SRC%"
    pause
    exit /b 1
)

tasklist /FI "IMAGENAME eq AfterFX.exe" 2>nul | find /I "AfterFX.exe" >nul
if not errorlevel 1 (
    echo FALHA: feche o After Effects antes de instalar.
    pause
    exit /b 1
)

copy /Y "%SRC%" "%DST%"
if errorlevel 1 (
    echo FALHA ao copiar. Rode como administrador.
    pause
    exit /b 1
)

powershell -NoProfile -Command "$a=(Get-FileHash '%SRC%').Hash; $b=(Get-FileHash '%DST%').Hash; if ($a -eq $b) { Write-Host 'INSTALADO: hash confere' -ForegroundColor Green } else { Write-Host 'ERRO: hash diferente' -ForegroundColor Red }"
pause
