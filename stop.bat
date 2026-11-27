@echo off
powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if ($c) { $c.OwningProcess | Select-Object -Unique | ForEach-Object { $p = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -eq 'node') { Stop-Process -Id $_ -Force; Write-Host ('Server stopped (PID ' + $_ + ')') } else { Write-Host ('Port 3000 is used by another program (PID ' + $_ + ' ' + $p.ProcessName + '), not stopped') } } } else { Write-Host 'Server is not running' }"
echo.
pause