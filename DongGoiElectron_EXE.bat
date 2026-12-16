@echo off
setlocal EnableExtensions
title Dong goi Electron Desktop Installer (.EXE) - Si Thoi Trang 6.0

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
cd /d "%ROOT_DIR%"

echo ====================================================================
echo   DONG GOI ELECTRON DESKTOP INSTALLER (.EXE) - SI THOI TRANG 6.0
echo ====================================================================
echo.
echo Goi Electron dong goi luon trinh duyet Chromium + Node.js vao 1 file
echo cai dat .EXE (NSIS) chuyen nghiep, chay doc lap tren moi may Windows.
echo (Can ket noi mang trong lan dau de tai thu vien electron-builder)
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [THONG BAO] May tinh chua cai Node.js!
    echo - Cach 1 (Khong can Node.js, dong goi ngay): Chay file DongGoiFileCaiDat_EXE.bat
    echo - Cach 2 (Dong goi Electron): Tai Node.js LTS tai https://nodejs.org roi chay lai file nay.
    echo.
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [LOI] Khong tim thay lenh npm. Vui long cai lai Node.js LTS.
    pause
    exit /b 1
)

echo [1/3] Dang tao bieu tuong (Icon) thoi trang 6.0...
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%\scripts\tao-icon.ps1" -OutDir "%ROOT_DIR%\assets"
if not exist "%ROOT_DIR%\assets\siquanao60.ico" (
    echo [LOI] Khong tao duoc file assets\siquanao60.ico!
    pause
    exit /b 1
)

if not exist "%ROOT_DIR%\node_modules\electron-builder" (
    echo [2/3] Dang tai thu vien Electron & Electron-Builder (lan dau mat ~1-2 phut)...
    call npm install
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien npm that bai. Kiem tra ket noi mang va thu lai!
        pause
        exit /b 1
    )
) else (
    echo [2/3] Da co san node_modules, bo qua buoc tai thu vien.
)

echo [3/3] Dang dong goi file cai dat Windows NSIS (.EXE)...
call npm run build:win
if errorlevel 1 (
    echo [LOI] Dong goi Electron that bai!
    pause
    exit /b 1
)

echo.
echo ====================================================================
echo   DONG GOI ELECTRON THANH CONG!
echo   Thu muc chua file cai dat .EXE: %ROOT_DIR%\dist-electron\
echo ====================================================================
echo.
if exist "%ROOT_DIR%\dist-electron" explorer "%ROOT_DIR%\dist-electron"
pause
exit /b 0
