@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul || goto failed
where npm.cmd >nul || goto failed
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm.cmd ci || goto failed
call npm.cmd run typecheck || goto failed
call npm.cmd test || goto failed
call npm.cmd run dist:win || goto failed
echo Portable smoke check passed.
explorer.exe /select,"%CD%\dist\DCH-LM-Agent-Portable-4.0.0-alpha.3.1-x64.exe"
pause
exit /b 0
:failed
echo Build failed. See log above. Node.js 22 or 24 and internet access required.
pause
exit /b 1
