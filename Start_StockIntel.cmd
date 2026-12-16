@echo off
setlocal
cd /d "%~dp0"
title StockIntel AI 2.0
echo Starting StockIntel AI 2.0...
if exist ".venv\Scripts\python.exe" goto deps
echo Creating a separate Python 3.13 environment...
py -3.13 -m venv .venv
if errorlevel 1 goto fail
:deps
if exist ".venv\.stockintel-ready" goto run
echo First run - installing the required libraries. Please wait.
".venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 goto fail
".venv\Scripts\python.exe" -m pip install --prefer-binary -r requirements.txt
if errorlevel 1 goto fail
".venv\Scripts\python.exe" -m pip check
if errorlevel 1 goto fail
echo ready> ".venv\.stockintel-ready"
:run
".venv\Scripts\python.exe" app.py %*
if errorlevel 1 goto fail
exit /b 0
:fail
echo.
echo StockIntel could not start. Check the messages above.
echo Make sure Python 3.13 is installed and the project is extracted from the ZIP.
echo If port 8520 is busy, close the older StockIntel window first.
pause
exit /b 1
