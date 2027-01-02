@echo off
title PREMBEATS Windows EXE Builder
echo ====================================================
echo   PREMBEATS - Music Beyond Boundaries
echo   Developed by Prem Sangam
echo   Windows 10/11 (64-bit) Installer + Portable Build
echo ====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo ERROR: Node.js is required. Install Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)

echo [1/4] Installing project dependencies...
call npm install --legacy-peer-deps
if %errorlevel% neq 0 goto fail

echo [2/4] Installing Electron and Electron Builder...
call npm install --no-save --legacy-peer-deps electron electron-builder
if %errorlevel% neq 0 goto fail

echo [3/4] Building React frontend and bundling local backend server...
call npm run build
if %errorlevel% neq 0 goto fail
call npm run build:server
if %errorlevel% neq 0 goto fail

echo [4/4] Packaging Windows Installer + Portable EXE...
call npx electron-builder --config electron-builder.json --win
if %errorlevel% neq 0 goto fail

echo.
echo SUCCESS! Your installer and portable EXEs are inside the "release" folder.
explorer release
pause
exit /b 0

:fail
echo.
echo Build failed. Check the messages above and try again.
pause
exit /b 1
