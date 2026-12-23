@echo off
title BedFinder - Windows Desktop App Launcher
echo ==========================================================
echo   BedFinder - Smart Hospital Bed Search ^& Booking
echo ==========================================================
echo.

cd /d "%~dp0"

where java >nul 2>&1
if errorlevel 1 (
    echo [Error] Java JDK 17 or newer was not found on PATH.
    echo Install JDK 17+ from https://adoptium.net and try again.
    pause
    exit /b 1
)

where mvn >nul 2>&1
if errorlevel 1 (
    echo [Error] Maven was not found on PATH.
    echo Install Apache Maven and add its bin folder to PATH.
    pause
    exit /b 1
)

if "%BEDFINDER_ADMIN_PASSWORD%"=="" (
    echo Note: Set BEDFINDER_ADMIN_PASSWORD before launching to enable Admin sign-in.
    set /p BEDFINDER_ADMIN_PASSWORD=Enter an Admin password for this session (or press Enter to skip): 
)

echo.
echo Starting BedFinder server on http://localhost:8080 ...
start "BedFinder Server" cmd /k "mvn compile exec:java"

echo Waiting for server to initialize...
timeout /t 5 /nobreak >nul

where msedge >nul 2>&1
if not errorlevel 1 (
    start "" msedge --app=http://localhost:8080
    goto :done
)

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://localhost:8080
    goto :done
)

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://localhost:8080
    goto :done
)

start "" http://localhost:8080

:done
echo BedFinder desktop window launched. Keep the "BedFinder Server" window open while using the app.
exit /b 0
