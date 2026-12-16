@echo off
setlocal EnableExtensions
title Dong goi bo cai dat don file (.EXE) - Si Thoi Trang 6.0

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

echo ====================================================================
echo   DONG GOI FILE CAI DAT DON (.EXE) - SI THOI TRANG 6.0 (OFFLINE)
echo ====================================================================
echo.
echo Cong cu: Windows IExpress + PowerShell (Khong can tai them thu vien)
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%\scripts\dong-goi-exe.ps1" -RootDir "%ROOT_DIR%"
echo.
pause
exit /b %errorlevel%
