@echo off
setlocal
set "DCH_LOCAL_PROTOCOL=1"
echo Start LM Studio with a chat model already loaded.
echo Close DCH Local if open, then use the Bionic question in START-HERE-RU.md.
echo If needed, use the LM Studio button in the chat to choose a model or address.
echo Local counters only: "%APPDATA%\DCH Local 15\acceptance-summary.json"
start "" "%~dp0DCH Local.exe"
