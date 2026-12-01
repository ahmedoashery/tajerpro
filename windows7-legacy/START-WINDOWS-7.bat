@echo off
chcp 65001 >nul
title TajirPro Windows 7 Edition
cd /d "%~dp0"

if not exist "%~dp0TajirPro.exe" (
  call "%~dp0BUILD-DESKTOP-EXE.bat" --silent >nul 2>nul
)

if not "%TAJIRPRO_SETUP_ONLY%"=="1" (
  powershell -NoProfile -Command "try { $r = (New-Object System.Net.WebClient).DownloadString('http://127.0.0.1:3000/api/health'); if ($r -match 'healthy' -and $r -match 'storeName') { exit 0 } else { exit 1 } } catch { exit 1 }"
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
  ".runtime\node\node.exe" scripts\auto-start.cjs %AUTO_ARGS%
  goto :after_run
)

where node >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  node scripts\auto-start.cjs %AUTO_ARGS%
  goto :after_run
)

echo [AUTO-SETUP] Node.js not found. Downloading Node.js v13.14.0 (Last official Windows 7 build)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; New-Item -ItemType Directory -Force '.runtime' | Out-Null; $arch=if([IntPtr]::Size -eq 8){'x64'}else{'x86'}; $z='node-v13.14.0-win-'+$arch; $zip=(Resolve-Path '.runtime').Path+'\'+$z+'.zip'; $ext=(Resolve-Path '.runtime').Path+'\extract'; (New-Object System.Net.WebClient).DownloadFile('https://nodejs.org/dist/v13.14.0/'+$z+'.zip', $zip); if(Test-Path $ext){Remove-Item -Recurse -Force $ext}; New-Item -ItemType Directory -Force $ext | Out-Null; $sh=New-Object -ComObject Shell.Application; $sh.NameSpace($ext).CopyHere($sh.NameSpace($zip).Items(), 16); Move-Item ($ext+'\'+$z) ((Resolve-Path '.runtime').Path+'\node'); Remove-Item -Force $zip; Remove-Item -Recurse -Force $ext"
if not exist ".runtime\node\node.exe" (
  echo [ERROR] Automatic download failed. Please install Node.js v13.14.0 from:
  echo https://nodejs.org/dist/v13.14.0/
  pause
  exit /b 1
)

set "PATH=%~dp0.runtime\node;%PATH%"
".runtime\node\node.exe" scripts\auto-start.cjs %AUTO_ARGS%

:after_run
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Server stopped with an error.
  pause
)
