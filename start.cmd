@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\.runtime\node-v22.16.0-win-x64;%PATH%"
set "PYTHONUTF8=1"
if not exist ".venv\Scripts\python.exe" goto setup
if not exist "dist\index.html" goto setup
goto run
:setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
if errorlevel 1 goto failed
:run
".venv\Scripts\python.exe" -m backend.app
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
