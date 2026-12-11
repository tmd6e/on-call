@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto missing
where git >nul 2>&1
if errorlevel 1 goto missing
node -e "const [m,n]=process.versions.node.split('.').map(Number);if(m<24||(m===24&&n<10))process.exit(1)"
if errorlevel 1 goto missing
if not defined PORT set PORT=3210
node launcher.mjs open
if not errorlevel 1 exit /b 0
if exist game.mjs goto ready
if not exist node_modules\tsx (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
if not exist out\index.html (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
:ready
set RELAY_OPEN=1
if exist game.mjs (
  node game.mjs
) else (
  call npm.cmd start
)
if errorlevel 1 goto failed
exit /b
:missing
echo Install Node.js 24.10 or newer and Git for Windows, then launch again.
:failed
pause


