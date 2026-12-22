@echo off
title Blind Script Typing Competition Platform
cls
color 0B
echo ====================================================================
echo       BLIND SCRIPT TYPING COMPETITION - ONE CLICK RUN
echo ====================================================================
echo.
echo [1/3] Checking and clearing ports 5000 and 5173...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000 ^| findstr LISTENING 2^>nul') do taskkill /F /PID %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING 2^>nul') do taskkill /F /PID %%a >nul 2>&1

echo [2/3] Ensuring frontend bundle is ready...
if not exist "client\dist" (
    echo Compiling production assets...
    call npm --prefix client run build
)

echo [3/3] Starting Backend Server and Frontend Dev Server...
echo.
echo ====================================================================
echo   PORTAL ACCESS LINKS:
echo   --------------------
echo   * Host / Admin Portal : http://localhost:5173/host
echo   * Participant Join    : http://localhost:5173/join/BLIND26
echo   * Live Projector      : http://localhost:5173/projector/BLIND26
echo   --------------------
echo   If Cloudflare tunnel is running, public HTTPS links will appear below!
echo ====================================================================
echo.

start "" http://localhost:5173/host
npm run dev
