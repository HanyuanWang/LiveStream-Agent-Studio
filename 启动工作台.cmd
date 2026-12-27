@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Missing Python virtual environment. Please see README.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -X utf8 start_local.py %*
if errorlevel 1 pause

