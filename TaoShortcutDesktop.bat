@echo off
setlocal EnableExtensions
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"

if exist "%APP_DIR%\scripts\tao-icon.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%APP_DIR%\scripts\tao-icon.ps1" -OutDir "%APP_DIR%\assets" >nul 2>&1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = $env:APP_DIR; $q = [char]34; " ^
  "$ico = Join-Path $dir 'assets\siquanao60.ico'; " ^
  "if (-not (Test-Path -LiteralPath $ico)) { $ico = 'shell32.dll,21' }; " ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$sc = $ws.CreateShortcut((Join-Path $desktop 'Si Thoi Trang 6.0.lnk')); " ^
  "$sc.TargetPath = 'wscript.exe'; " ^
  "$sc.Arguments = $q + (Join-Path $dir 'MoPhanMemBanSi_AnCuaSo.vbs') + $q; " ^
  "$sc.WorkingDirectory = $dir; " ^
  "$sc.IconLocation = $ico; " ^
  "$sc.Description = 'Phan mem quan ly ban si quan ao va cong no Si Thoi Trang 6.0'; " ^
  "$sc.Save()"

echo Da tao bieu tuong (Shortcut) "Si Thoi Trang 6.0" ngoai man hinh Desktop!
pause
