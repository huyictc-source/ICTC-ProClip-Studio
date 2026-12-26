@echo off
chcp 65001 >nul
title AI Digital Presenter & VFX Studio (D:\AI_MC_VFX_Studio)
cd /d "%~dp0"

echo ============================================================
echo   AI DIGITAL PRESENTER & VFX STUDIO (MC AO + 3D VFX)
echo ============================================================

if not exist "backend\.venv\Scripts\python.exe" (
    echo [+] Dang tao moi truong ao Python cho Backend...
    cd backend
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    cd ..
)

if not exist "frontend\node_modules" (
    echo [+] Dang cai dat cac goi npm cho Frontend...
    cd frontend
    call npm install
    cd ..
)

echo [+] Dang khoi dong Backend FastAPI tai http://localhost:8001 ...
start "VFX Studio Backend (8001)" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe main.py"

echo [+] Dang khoi dong Frontend Vite tai http://localhost:5173 ...
start "VFX Studio Frontend (5173)" cmd /k "cd /d %~dp0frontend && npm run dev"

timeout /t 3 >nul
start "" "http://localhost:5173"
echo [OK] Studio da san sang tai http://localhost:5173
