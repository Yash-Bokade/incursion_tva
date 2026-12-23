@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto offline
if not exist "frontend\dist\index.html" goto offline
".venv\Scripts\python.exe" -c "import fastapi, uvicorn, traci, sumo" 2>nul
if errorlevel 1 goto offline
".venv\Scripts\python.exe" -m backend.launch
if errorlevel 1 pause
exit /b
:offline
if exist "TVA Demo.html" (
  start "" "TVA Demo.html"
) else (
  echo See README.md for setup instructions.
  pause
)
