@echo off
setlocal EnableExtensions
title Go cai dat phan mem Si Thoi Trang 6.0

set "INSTALL_DIR=%LocalAppData%\SiThoiTrang60"

echo ====================================================================
echo         GO CAI DAT PHAN MEM SI THOI TRANG 6.0
echo ====================================================================
echo.
set /p "CONFIRM=Ban co chac chan muon go cai dat Si Thoi Trang 6.0? (Y/N): "
if /I not "%CONFIRM%"=="Y" (
    echo Da huy thao tac go cai dat.
    pause
    exit /b 0
)

echo.
set /p "KEEP_DATA=Ban co muon SAO LUU giu lai du lieu ban hang (data) vao Documents khong? (Y/N, mac dinh Y): "
if "%KEEP_DATA%"=="" set "KEEP_DATA=Y"

echo.
echo [1/4] Dang tat may chu cuc bo (neu dang chay)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:3868/api/shutdown' -TimeoutSec 2 | Out-Null } catch {}" >nul 2>&1
timeout /t 1 /nobreak >nul 2>&1

if /I not "%KEEP_DATA%"=="Y" goto SKIP_BACKUP
if not exist "%INSTALL_DIR%\data" goto SKIP_BACKUP

echo [2/4] Dang sao luu thu muc data sang Documents...
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%T"
set "BK_DIR=%USERPROFILE%\Documents\SiThoiTrang60_Backup_%STAMP%"
robocopy "%INSTALL_DIR%\data" "%BK_DIR%" /E /NFL /NDL /NJH /NJS /NC /NS /NP >nul
echo     -^> Da luu an toan tai: %BK_DIR%
goto STEP_SHORTCUTS

:SKIP_BACKUP
echo [2/4] Bo qua sao luu du lieu.

:STEP_SHORTCUTS
echo [3/4] Dang xoa shortcut Desktop, Start Menu va dang ky Windows...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$d = [Environment]::GetFolderPath('Desktop'); " ^
  "$s1 = Join-Path $d 'Si Thoi Trang 6.0.lnk'; if (Test-Path -LiteralPath $s1) { Remove-Item -LiteralPath $s1 -Force }; " ^
  "$sOld = Join-Path $d 'Quan Ly Ban Si - SiPro.lnk'; if (Test-Path -LiteralPath $sOld) { Remove-Item -LiteralPath $sOld -Force }; " ^
  "$sm = Join-Path ([Environment]::GetFolderPath('Programs')) 'Si Thoi Trang 6.0'; if (Test-Path -LiteralPath $sm) { Remove-Item -LiteralPath $sm -Recurse -Force }" >nul 2>&1

reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\SiThoiTrang60" /f >nul 2>&1

echo [4/4] Dang xoa thu muc cai dat %INSTALL_DIR%...
echo.
echo DA HOAN TAT GO CAI DAT SI THOI TRANG 6.0!
echo.
pause

if exist "%INSTALL_DIR%" (
    start "" /b cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q \"%INSTALL_DIR%\""
)
exit /b 0
