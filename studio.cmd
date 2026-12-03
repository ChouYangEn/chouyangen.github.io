@echo off
rem Double-click to open studio, the local editor for this site. Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org/ and try again. & pause & exit /b 1)
start "" /b cmd /c "%SystemRoot%\System32\timeout.exe /t 2 /nobreak >nul & start "" http://127.0.0.1:8010/"
node tools\studio.mjs 8010
if errorlevel 1 pause
