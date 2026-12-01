@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "SILENT_MODE=0"
if /I "%~1"=="--silent" set "SILENT_MODE=1"

set "CSC_EXE="
for %%P in (
  "%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  "%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
  "%SystemRoot%\Microsoft.NET\Framework64\v3.5\csc.exe"
  "%SystemRoot%\Microsoft.NET\Framework\v3.5\csc.exe"
  "%SystemRoot%\Microsoft.NET\Framework64\v2.0.50727\csc.exe"
  "%SystemRoot%\Microsoft.NET\Framework\v2.0.50727\csc.exe"
) do (
  if not defined CSC_EXE if exist "%%~P" set "CSC_EXE=%%~P"
)

if not defined CSC_EXE (
  if "%SILENT_MODE%"=="0" (
    echo [ERROR] Microsoft .NET Framework csc.exe was not found on this Windows machine.
    echo You can still run OPEN-DESKTOP-APP.bat directly.
    pause
  )
  exit /b 1
)

if "%SILENT_MODE%"=="0" (
  echo [TajirPro] Building native desktop executable TajirPro.exe...
)

taskkill /IM TajirPro.exe /F >nul 2>nul

set "ICON_ARG="
if exist "%~dp0TajirPro.ico" set "ICON_ARG=/win32icon:"%~dp0TajirPro.ico""

"%CSC_EXE%" /nologo /codepage:65001 /optimize+ /target:winexe %ICON_ARG% /out:"%~dp0TajirPro.exe" /r:System.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll "%~dp0scripts\TajirProLauncher.cs"
if %ERRORLEVEL% NEQ 0 (
  if "%SILENT_MODE%"=="0" (
    echo [ERROR] Failed to compile TajirPro.exe.
    pause
  )
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $ws = New-Object -ComObject WScript.Shell; $desk = [Environment]::GetFolderPath('Desktop'); $lnk = $ws.CreateShortcut((Join-Path $desk 'TajirPro.lnk')); $lnk.TargetPath = '%~dp0TajirPro.exe'; $lnk.WorkingDirectory = '%~dp0'; if (Test-Path '%~dp0TajirPro.ico') { $lnk.IconLocation = '%~dp0TajirPro.ico' }; $lnk.Description = 'TajirPro Desktop Application'; $lnk.Save() } catch {}" >nul 2>nul

if "%SILENT_MODE%"=="0" (
  echo [OK] Created TajirPro.exe and Desktop shortcut TajirPro.lnk successfully!
  echo Starting TajirPro.exe...
  start "" "%~dp0TajirPro.exe"
)
exit /b 0
