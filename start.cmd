@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || (
  echo Could not open the RASTA folder. Extract the ZIP first.
  pause
  exit /b 1
)

set "runtime="
set "args="
if exist ".venv\Scripts\python.exe" call :probe "%CD%\.venv\Scripts\python.exe"
if not defined runtime call :probe "py.exe" -3
if not defined runtime for /f "delims=" %%P in ('where.exe python.exe python3.exe 2^>nul') do (
  if not defined runtime call :probe "%%P"
)

if /i "%~1"=="live" goto live
if not exist "index.html" (
  echo Cannot find index.html. Extract the whole project and try again.
  goto failed
)
if not defined runtime goto direct
if not exist "TVA Demo.html" goto direct
echo RASTA - opening the local replay server. Press Ctrl+C to stop it.
if /i "%~1"=="check" goto done
"%runtime%" %args% -m scripts.play
if not errorlevel 1 goto done
echo The replay server could not start.

:direct
echo RASTA - opening index.html with the browser traffic model.
if /i "%~1"=="check" goto done
start "" "%CD%\index.html"
if errorlevel 1 (
  echo Open index.html in your browser.
  goto failed
)
goto done

:live
if not defined runtime (
  echo Live SUMO needs Python. See Live SUMO in README.md.
  goto failed
)
if not exist "frontend\dist\index.html" (
  echo Build the frontend first. See Live SUMO in README.md.
  goto failed
)
"%runtime%" %args% -m backend.launch
if errorlevel 1 goto failed
goto done

:probe
rem Skip the two Windows Store shortcuts on systems without Python.
if /i "%~1"=="%LOCALAPPDATA%\Microsoft\WindowsApps\python.exe" exit /b 0
if /i "%~1"=="%LOCALAPPDATA%\Microsoft\WindowsApps\python3.exe" exit /b 0
"%~1" %2 -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>&1
if errorlevel 1 exit /b 0
set "runtime=%~1"
set "args=%2"
exit /b 0

:failed
popd
pause
exit /b 1

:done
popd
exit /b 0
