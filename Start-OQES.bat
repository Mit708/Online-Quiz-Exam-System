@echo off
title OQES - Online Quiz & Exam System (Full Auto-Launcher)
cd /d "%~dp0"

echo ============================================================
echo   Starting OQES (MongoDB + Backend Server + Frontend UI)
echo ============================================================
echo.

:: 1. Ensure Windows MongoDB service is running (if installed as service)
sc query MongoDB >nul 2>&1
if %errorlevel%==0 (
  sc query MongoDB | findstr /i "RUNNING" >nul 2>&1
  if not %errorlevel%==0 (
    echo [1/3] Starting MongoDB Windows Service...
    net start MongoDB >nul 2>&1
  ) else (
    echo [1/3] MongoDB service is already running.
  )
) else (
  echo [1/3] MongoDB service check delegated to backend auto-starter.
)

:: 2. Open browser once Vite & Backend are listening
echo [2/3] Launching Backend (port 5000) and Frontend (port 5173)...
start "" powershell -NoProfile -WindowStyle Hidden -Command "$deadline=(Get-Date).AddSeconds(25); while((Get-Date) -lt $deadline){ try { $h=Invoke-RestMethod -Uri 'http://127.0.0.1:5000/api/health' -TimeoutSec 2; $v=Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 2; if($h.ok -and $v.StatusCode -eq 200){ Start-Process 'http://localhost:5173'; break } } catch {}; Start-Sleep -Milliseconds 600 }"

:: 3. Run unified project dev stack (Backend + Frontend)
echo [3/3] Starting OQES services... Keep this window open while using the app.
npm run dev
pause
