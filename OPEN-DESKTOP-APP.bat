@echo off
chcp 65001 >nul
title TajirPro Desktop App
cd /d "%~dp0"

if not exist "%~dp0TajirPro.exe" (
  call "%~dp0BUILD-DESKTOP-EXE.bat" --silent >nul 2>nul
)

if exist "%~dp0TajirPro.exe" (
  start "" "%~dp0TajirPro.exe"
  exit /b 0
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content -match 'healthy' -and $r.Content -match 'storeName') { exit 0 } else { exit 1 } } catch { exit 1 }"
if %ERRORLEVEL% EQU 0 (
  echo [TajirPro] Server already running. Opening single Desktop App window...
  powershell -NoProfile -Command "$url='http://127.0.0.1:3000'; $prof='%~dp0.runtime\app-profile'; New-Item -ItemType Directory -Force $prof | Out-Null; $bins=@(\"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe\",\"$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe\"); $b=$bins | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1; if ($b) { Start-Process -FilePath $b -ArgumentList \"--app=$url --user-data-dir=`\"$prof`\" --window-size=1366,840 --no-first-run\" } else { Start-Process $url }"
  exit /b 0
)

call "%~dp0START-WINDOWS.bat"
