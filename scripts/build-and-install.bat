@echo off
call "%~dp0build-effect.bat"
if errorlevel 1 exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-effect.ps1"
