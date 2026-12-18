@echo off
setlocal
set "DCH_LOCAL_PROTOCOL=1"
echo Step 1: Start the LM Studio server on port 1234 with qwen/qwen3.5-9b.
echo Step 2: Close DCH Local if open, then use the single Bionic message in START-HERE-RU.md.
echo Local counters only: "%APPDATA%\DCH Local 15\acceptance-summary.json"
start "" "%~dp0DCH Local.exe"
