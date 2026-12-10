@echo off
chcp 65001 >nul
setlocal
set "PORT=3100"
cd /d %~dp0
title 小满 · 端口 %PORT%

set "APP=%~dp0"
if "%APP:~-1%"=="\" set "APP=%APP:~0,-1%"
set "VBS=%APP%\小满.vbs"
set "ICO=%APP%\小满.ico"

echo ============================================
echo   小满 · 大学生个人生活管理 App
echo   当前目录: %APP%
echo ============================================
echo.

rem ---------- 1. 检查 Node.js ----------
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js。
  echo        请先安装 Node.js 18 或以上版本（推荐 20 / 22 LTS）：
  echo        https://nodejs.org/zh-cn/download
  echo        安装完成后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do set "NODEV=%%v"
echo [1/4] Node.js 版本: %NODEV%

rem ---------- 2. 首次运行安装依赖 ----------
if not exist node_modules (
  echo [2/4] 首次运行，正在安装依赖（约 1-3 分钟，需要联网）...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败。请检查网络后重新双击本文件。
    pause
    exit /b 1
  )
) else (
  echo [2/4] 依赖已就绪（node_modules 存在）
)

if not exist data mkdir data

rem ---------- 3. 首次运行自动创建桌面快捷方式（已存在则跳过） ----------
set "PORT=%PORT%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=Join-Path ([Environment]::GetFolderPath('Desktop')) '小满.lnk'; if (Test-Path $p) { Write-Host '[3/4] 桌面快捷方式已存在，跳过' } elseif (Test-Path $env:VBS) { $s=(New-Object -ComObject WScript.Shell).CreateShortcut($p); $s.TargetPath=Join-Path $env:WINDIR 'System32\wscript.exe'; $s.Arguments='\"' + $env:VBS + '\"'; $s.WorkingDirectory=$env:APP; if (Test-Path $env:ICO) { $s.IconLocation=$env:ICO + ',0' }; $s.Description='小满 · 大学生个人生活管理'; $s.WindowStyle=7; $s.Save(); Write-Host '[3/4] 已在桌面创建快捷方式：小满' } else { Write-Host '[3/4] 未找到 小满.vbs，跳过快捷方式' }"

rem ---------- 4. 端口检查后启动 ----------
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue) { exit 1 } else { exit 0 }"
if %errorlevel%==1 (
  echo [4/4] 服务已在 %PORT% 端口运行，直接打开页面...
  echo       如需重启服务，请先双击 stop.bat
  start "" http://localhost:%PORT%
  ping -n 4 127.0.0.1 >nul
  exit /b
)

echo [4/4] 正在启动服务（日志: data\server.log）...
start "小满服务 - 关闭此窗口即停止" /min cmd /c "node server/index.js"
ping -n 4 127.0.0.1 >nul

echo.
echo ============================================
echo   已启动: http://localhost:%PORT%
echo   浏览器未自动打开时，请手动访问上面的地址
echo   以后也可以双击桌面的"小满"图标启动
echo   停止服务: 双击 stop.bat，或关闭最小化的"小满服务"窗口
echo ============================================
start "" http://localhost:%PORT%
ping -n 4 127.0.0.1 >nul
exit /b 0
