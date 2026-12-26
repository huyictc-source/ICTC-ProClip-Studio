@echo off
chcp 65001 >nul
title ICTC ProClip Studio v1.0.0 — Desktop App
cd /d "%~dp0"

echo ============================================================
echo   ICTC PROCLIP STUDIO v1.0.0 — PC DESKTOP VIDEO EDITOR
echo ============================================================

if not exist "backend\.venv\Scripts\python.exe" (
    echo [+] Dang khoi tao moi truong Python Backend...
    cd backend
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    cd ..
)

if not exist "frontend\dist\index.html" (
    echo [+] Dang bien dich giao dien Studio PC (frontend/dist)...
    cd frontend
    if not exist "node_modules" call npm install
    call npm run build
    cd ..
)

echo [+] Dang mo cua so ung dung ICTC ProClip Studio...
start "" "backend\.venv\Scripts\pythonw.exe" "ICTC_ProClip_Studio.pyw"
