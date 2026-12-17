@echo off
setlocal EnableExtensions
title Cai dat phan mem Si Thoi Trang 6.0 (Quan ly ban si quan ao)

set "SRC_DIR=%~dp0"
if "%SRC_DIR:~-1%"=="\" set "SRC_DIR=%SRC_DIR:~0,-1%"
set "INSTALL_DIR=%LocalAppData%\SiThoiTrang60"
set "FROM_EXE=0"
if /I "%~1"=="/FROM_EXE" set "FROM_EXE=1"

echo ====================================================================
echo      CAI DAT PHAN MEM SI THOI TRANG 6.0 - QUAN LY BAN SI QUAN AO
echo ====================================================================
echo.
echo Thu muc cai dat : %INSTALL_DIR%
echo Thu muc du lieu : %INSTALL_DIR%\data (duoc giu nguyen khi nang cap)
echo.

:: Dung may chu cu neu dang chay de cap nhat sach se
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:3868/api/shutdown' -TimeoutSec 2 | Out-Null } catch {}" >nul 2>&1
timeout /t 1 /nobreak >nul 2>&1

if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
if not exist "%INSTALL_DIR%\data" mkdir "%INSTALL_DIR%\data"

echo [1/4] Dang sao chep tep ung dung...
robocopy "%SRC_DIR%\web" "%INSTALL_DIR%\web" /E /NFL /NDL /NJH /NJS /NC /NS /NP >nul
if errorlevel 8 goto COPY_ERR

robocopy "%SRC_DIR%\server" "%INSTALL_DIR%\server" /E /NFL /NDL /NJH /NJS /NC /NS /NP >nul
if errorlevel 8 goto COPY_ERR

if exist "%SRC_DIR%\scripts" (
    robocopy "%SRC_DIR%\scripts" "%INSTALL_DIR%\scripts" /E /NFL /NDL /NJH /NJS /NC /NS /NP >nul
    if errorlevel 8 goto COPY_ERR
)

if exist "%SRC_DIR%\assets" (
    robocopy "%SRC_DIR%\assets" "%INSTALL_DIR%\assets" /E /NFL /NDL /NJH /NJS /NC /NS /NP >nul
    if errorlevel 8 goto COPY_ERR
)

for %%F in (SiThoiTrang60.exe MoPhanMemBanSi.bat MoPhanMemBanSi_AnCuaSo.vbs TaoShortcutDesktop.bat GoCaiDatPhanMem.bat version.json release-config.json README.md) do (
    if exist "%SRC_DIR%\%%F" copy /Y "%SRC_DIR%\%%F" "%INSTALL_DIR%\%%F" >nul
)

echo [2/4] Dang tao bieu tuong (Icon) thoi trang 6.0...
if exist "%INSTALL_DIR%\scripts\tao-icon.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%INSTALL_DIR%\scripts\tao-icon.ps1" -OutDir "%INSTALL_DIR%\assets" >nul 2>&1
)

echo [3/4] Dang tao bieu tuong Desktop va Start Menu...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$install = $env:INSTALL_DIR; $q = [char]34; " ^
  "$ico = Join-Path $install 'assets\siquanao60.ico'; " ^
  "if (-not (Test-Path -LiteralPath $ico)) { $ico = 'shell32.dll,21' }; " ^
  "$fast = Join-Path $install 'SiThoiTrang60.exe'; " ^
  "$useFast = Test-Path -LiteralPath $fast; " ^
  "$target = if ($useFast) { $fast } else { 'wscript.exe' }; " ^
  "$args = if ($useFast) { '' } else { $q + (Join-Path $install 'MoPhanMemBanSi_AnCuaSo.vbs') + $q }; " ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$sc1 = $ws.CreateShortcut((Join-Path $desktop 'Si Thoi Trang 6.0.lnk')); " ^
  "$sc1.TargetPath = $target; " ^
  "if ($args) { $sc1.Arguments = $args }; " ^
  "$sc1.WorkingDirectory = $install; " ^
  "$sc1.IconLocation = $ico; " ^
  "$sc1.Description = 'Phan mem quan ly ban si quan ao va cong no Si Thoi Trang 6.0'; " ^
  "$sc1.Save(); " ^
  "$smDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'Si Thoi Trang 6.0'; " ^
  "if (-not (Test-Path -LiteralPath $smDir)) { New-Item -ItemType Directory -Path $smDir -Force | Out-Null }; " ^
  "$sc2 = $ws.CreateShortcut((Join-Path $smDir 'Si Thoi Trang 6.0.lnk')); " ^
  "$sc2.TargetPath = $target; " ^
  "if ($args) { $sc2.Arguments = $args }; " ^
  "$sc2.WorkingDirectory = $install; " ^
  "$sc2.IconLocation = $ico; " ^
  "$sc2.Description = 'Phan mem quan ly ban si quan ao va cong no Si Thoi Trang 6.0'; " ^
  "$sc2.Save(); " ^
  "$sc3 = $ws.CreateShortcut((Join-Path $smDir 'Go cai dat Si Thoi Trang 6.0.lnk')); " ^
  "$sc3.TargetPath = Join-Path $install 'GoCaiDatPhanMem.bat'; " ^
  "$sc3.WorkingDirectory = $install; " ^
  "$sc3.IconLocation = 'shell32.dll,31'; " ^
  "$sc3.Description = 'Go cai dat phan mem Si Thoi Trang 6.0'; " ^
  "$sc3.Save()"

echo [4/4] Dang dang ky ung dung trong Windows (Installed Apps)...
set "UNINST_KEY=HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\SiThoiTrang60"
reg add "%UNINST_KEY%" /v "DisplayName" /t REG_SZ /d "Si Thoi Trang 6.0 - Quan Ly Ban Si Quan Ao" /f >nul
reg add "%UNINST_KEY%" /v "DisplayVersion" /t REG_SZ /d "6.6.0" /f >nul
reg add "%UNINST_KEY%" /v "Publisher" /t REG_SZ /d "Si Thoi Trang 6.0" /f >nul
reg add "%UNINST_KEY%" /v "InstallLocation" /t REG_SZ /d "%INSTALL_DIR%" /f >nul
reg add "%UNINST_KEY%" /v "DisplayIcon" /t REG_SZ /d "%INSTALL_DIR%\assets\siquanao60.ico" /f >nul
reg add "%UNINST_KEY%" /v "UninstallString" /t REG_SZ /d "\"%INSTALL_DIR%\GoCaiDatPhanMem.bat\"" /f >nul
reg add "%UNINST_KEY%" /v "NoModify" /t REG_DWORD /d 1 /f >nul
reg add "%UNINST_KEY%" /v "NoRepair" /t REG_DWORD /d 1 /f >nul

echo.
echo ====================================================================
echo  CAI DAT THANH CONG!
echo  - Da tao bieu tuong "Si Thoi Trang 6.0" ngoai man hinh Desktop
echo  - Da them vao Windows Start Menu va danh sach ung dung da cai
echo ====================================================================
echo.
echo Dang khoi dong phan mem Si Thoi Trang 6.0...
start "" wscript.exe "%INSTALL_DIR%\MoPhanMemBanSi_AnCuaSo.vbs"

if "%FROM_EXE%"=="0" (
    echo.
    pause
)
exit /b 0

:COPY_ERR
echo.
echo [LOI] Khong the sao chep tep cai dat. Vui long dong phan mem cu va thu lai!
pause
exit /b 1
