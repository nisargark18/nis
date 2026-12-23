@echo off
title BedFinder - Build Windows App Package
echo ==========================================================
echo   BedFinder - Windows App Packager (jpackage)
echo ==========================================================
echo.

cd /d "%~dp0"

where jpackage >nul 2>&1
if errorlevel 1 (
    echo [Error] jpackage was not found. Install JDK 17 or newer (includes jpackage).
    pause
    exit /b 1
)

where mvn >nul 2>&1
if errorlevel 1 (
    echo [Error] Maven was not found on PATH.
    pause
    exit /b 1
)

echo [1/3] Building BedFinder JAR...
call mvn clean package -DskipTests
if errorlevel 1 (
    echo [Error] Maven build failed.
    pause
    exit /b 1
)

echo [2/3] Copying runtime dependencies (Gson, SQLite JDBC)...
if exist target\pkg-input rmdir /s /q target\pkg-input
mkdir target\pkg-input
copy target\bedfinder-system-2.0.0.jar target\pkg-input\ >nul
call mvn dependency:copy-dependencies -DincludeScope=runtime -DoutputDirectory=target\pkg-input
if errorlevel 1 (
    echo [Error] Could not copy dependencies.
    pause
    exit /b 1
)

echo [3/3] Creating Windows desktop app folder in dist-windows\BedFinder ...
if not exist dist-windows mkdir dist-windows

jpackage ^
  --type app-image ^
  --name BedFinder ^
  --input target\pkg-input ^
  --main-jar bedfinder-system-2.0.0.jar ^
  --main-class com.bedfinder.MainServer ^
  --dest dist-windows ^
  --win-console

if errorlevel 1 (
    echo [Error] jpackage failed. Ensure JDK 17+ is installed.
    pause
    exit /b 1
)

echo.
echo Done! Launch dist-windows\BedFinder\BedFinder.exe
echo Then open http://localhost:8080 (or use run-windows.bat for automatic app window launch).
pause
