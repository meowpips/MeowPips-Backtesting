@echo off
cd /d "%~dp0"
if not exist node_modules\lightweight-charts call npm install
call npm run build
if errorlevel 1 (
  pause
  exit /b
)
start "" http://127.0.0.1:4173
node server.cjs
pause
