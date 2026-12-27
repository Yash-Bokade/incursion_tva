@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\dist\index.html" goto offline
set "PY="
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import fastapi, uvicorn, traci, sumo" 2>nul && set "PY=.venv\Scripts\python.exe"
)
if not defined PY (
  python -c "import fastapi, uvicorn, traci, sumo" 2>nul && set "PY=python"
)
if not defined PY goto offline
"%PY%" -m backend.launch
if errorlevel 1 pause
exit /b
:offline
if exist "index.html" (
  where py >nul 2>nul && (py -3 -m scripts.play && exit /b)
  where python >nul 2>nul && (python -m scripts.play && exit /b)
)
if exist "TVA Demo.html" (
  start "" "TVA Demo.html"
) else (
  echo See README.md for setup instructions.
  pause
)
