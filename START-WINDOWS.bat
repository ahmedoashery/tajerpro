@echo off
chcp 65001 >nul
title TajirPro POS & Store Server
cd /d "%~dp0"

if not exist "%~dp0TajirPro.exe" (
  call "%~dp0BUILD-DESKTOP-EXE.bat" --silent >nul 2>nul
)

if not "%TAJIRPRO_SETUP_ONLY%"=="1" (
  powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content -match 'healthy' -and $r.Content -match 'storeName') { exit 0 } else { exit 1 } } catch { exit 1 }"
  if %ERRORLEVEL% EQU 0 (
    echo [TajirPro] Server is already running on http://127.0.0.1:3000 (single instance).
    if exist "%~dp0TajirPro.exe" (
      start "" "%~dp0TajirPro.exe"
    ) else (
      powershell -NoProfile -Command "$url='http://127.0.0.1:3000'; $prof='%~dp0.runtime\app-profile'; New-Item -ItemType Directory -Force $prof | Out-Null; $bins=@(\"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe\",\"$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe\"); $b=$bins | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1; if ($b) { Start-Process -FilePath $b -ArgumentList \"--app=$url --user-data-dir=`\"$prof`\" --window-size=1366,840 --no-first-run\" } else { Start-Process $url }"
    )
    exit /b 0
  )
)

set "AUTO_ARGS="
if "%TAJIRPRO_SETUP_ONLY%"=="1" set "AUTO_ARGS=--setup-only"

if exist ".runtime\node\node.exe" (
  set "PATH=%~dp0.runtime\node;%PATH%"
  ".runtime\node\node.exe" scripts\auto-start.mjs %AUTO_ARGS%
  goto :after_run
)

where node >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  node scripts\auto-start.mjs %AUTO_ARGS%
  goto :after_run
)

echo [AUTO-SETUP] Node.js not found globally. Downloading portable Node.js v22.14.0 LTS...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; New-Item -ItemType Directory -Force '.runtime' | Out-Null; $arch=if($env:PROCESSOR_ARCHITECTURE -eq 'ARM64'){'arm64'}else{'x64'}; $z='node-v22.14.0-win-'+$arch; Invoke-WebRequest -Uri ('https://nodejs.org/dist/v22.14.0/'+$z+'.zip') -OutFile ('.runtime\'+$z+'.zip') -UseBasicParsing; Expand-Archive -Path ('.runtime\'+$z+'.zip') -DestinationPath '.runtime\extract' -Force; Move-Item -Path ('.runtime\extract\'+$z) -Destination '.runtime\node'; Remove-Item -Force ('.runtime\'+$z+'.zip'); Remove-Item -Recurse -Force '.runtime\extract'"
if not exist ".runtime\node\node.exe" (
  echo [ERROR] Failed to download portable Node.js. Please install Node.js 22 LTS from https://nodejs.org/
  pause
  exit /b 1
)

set "PATH=%~dp0.runtime\node;%PATH%"
".runtime\node\node.exe" scripts\auto-start.mjs %AUTO_ARGS%

:after_run
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Server stopped with an error.
  pause
)
