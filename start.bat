@echo off
cd /d %~dp0
if not exist data mkdir data

rem If server is already running, just open the page (avoid double start)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 1 } else { exit 0 }"
if %errorlevel%==1 (
  echo Server is already running. Opening page...
  start "" http://localhost:3000
  exit /b
)

echo Starting server in background (log: data\server.log)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'D:\Scripts\node.exe' -ArgumentList 'server/index.js' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
ping -n 3 127.0.0.1 >nul
start "" http://localhost:3000
echo Started. This window can be closed; server keeps running.
echo To stop the server, double-click stop.bat