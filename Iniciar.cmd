@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 24 ou superior em nodejs.org && pause && exit /b 1)
if not exist node_modules\ws call npm ci --omit=dev
if not exist node_modules\ws (pause && exit /b 1)
start "" http://localhost:3000
call npm start
pause
