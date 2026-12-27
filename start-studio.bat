@echo off
chcp 65001 >nul
setlocal

set "ROOT_DIR=%~dp0"
set "PY311=%LOCALAPPDATA%\Programs\Python\Python311\python.exe"

if exist "%PY311%" (
    set "PYTHON_BIN=%PY311%"
) else (
    set "PYTHON_BIN=python"
)

echo [Karaoke Studio] Starting Backend (FastAPI on http://127.0.0.1:8000)...
start "Karaoke Studio - Backend" cmd /k "cd /d "%ROOT_DIR%backend" && "%PYTHON_BIN%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

echo [Karaoke Studio] Starting Frontend (Vite on http://localhost:5173)...
start "Karaoke Studio - Frontend" cmd /k "cd /d "%ROOT_DIR%frontend" && npm run dev"

timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"
