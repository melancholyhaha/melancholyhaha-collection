@echo off
set "PORT=3100"
cd /d %~dp0
title 生活管家 · 华为云版 · 端口 %PORT%
echo [华为云] 本窗口对应文件夹: %~dp0
if not exist data mkdir data

rem only start if THIS port is free; otherwise just open the page
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue) { exit 1 } else { exit 0 }"
if %errorlevel%==1 (
  echo Server already running on port %PORT%. Opening page...
  start "" http://localhost:%PORT%
  exit /b
)

echo Starting server in background on port %PORT% (log: data\server.log)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:PORT='%PORT%'; Start-Process -FilePath 'D:\Scripts\node.exe' -ArgumentList 'server/index.js' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
ping -n 3 127.0.0.1 >nul
start "" http://localhost:%PORT%
echo Started on port %PORT%. This window can be closed; server keeps running.
echo To stop this server, double-click stop.bat
