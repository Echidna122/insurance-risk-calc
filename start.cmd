@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
 if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" -m venv .venv
 ) else (
  py -3.12 -m venv .venv
 )
 if errorlevel 1 goto failed
)
if not exist ".venv\ready" (
 .venv\Scripts\python.exe -m pip install -r requirements.txt
 if errorlevel 1 goto failed
 echo installed>.venv\ready
)
if not exist "data\danish.csv" .venv\Scripts\python.exe fetch_data.py
if not exist "dist\index.html" (
 call npm ci
 if errorlevel 1 goto failed
 call npm run build
 if errorlevel 1 goto failed
)
echo Open http://127.0.0.1:8100/
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8100
if errorlevel 1 goto failed
exit /b
:failed
echo Setup or startup failed. See README.md for manual setup.
pause
exit /b 1
