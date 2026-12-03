@echo off
rem Double-click to preview the site. Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org/ and try again. & pause & exit /b 1)
start "" /b cmd /c "%SystemRoot%\System32\timeout.exe /t 2 /nobreak >nul & start "" http://127.0.0.1:8000/index_style.html"
node tools\serve.mjs 8000
if errorlevel 1 pause
