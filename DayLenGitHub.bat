@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ====================================================================
echo   SI THOI TRANG 6.0 - DAY MA NGUON & PHAT HANH LEN GITHUB RELEASES
echo ====================================================================
echo.
echo Repository: https://github.com/ngd7320/sithoitrang60.git
echo.

where git >nul 2>&1
if errorlevel 1 (
    echo [LOI] Khong tim thay Git tren may tinh nay.
    pause
    exit /b 1
)

for /f "usebackq delims=" %%V in (`powershell -NoProfile -Command "(Get-Content -LiteralPath 'version.json' -Raw -Encoding UTF8 | ConvertFrom-Json).version"`) do set "APP_VER=%%V"
if "%APP_VER%"=="" set "APP_VER=6.5.0"
set "TAG_NAME=v%APP_VER%"

echo [1/3] Kiem tra thay doi & commit (Phien ban: %TAG_NAME%)...
git add -A
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "Release %TAG_NAME%: Cap nhat Si Thoi Trang 6.0"
) else (
    echo   - Khong co thay doi moi can commit.
)

git rev-parse "%TAG_NAME%" >nul 2>&1
if errorlevel 1 (
    echo [2/3] Tao tag phien ban %TAG_NAME%...
    git tag -a "%TAG_NAME%" -m "Si Thoi Trang 6.0 %TAG_NAME%"
) else (
    echo [2/3] Cap nhat tag %TAG_NAME% ve ban moi nhat...
    git tag -f -a "%TAG_NAME%" -m "Si Thoi Trang 6.0 %TAG_NAME%"
)

echo.
echo [3/3] Dang day nhanh main va tag %TAG_NAME% len GitHub...
echo   (Neu cua so "Sign in with your browser" bat len, hay bam dang nhap GitHub!)
echo.
git push -u origin main
if errorlevel 1 (
    echo.
    echo [CANH BAO] Day nhanh main len GitHub chua thanh cong.
    echo   - Kiem tra ket noi mang hoac dang nhap dung tai khoan GitHub ngd7320.
    echo   - Neu kho GitHub da co san file README khoi tao, thu chay: git pull origin main --allow-unrelated-histories
    pause
    exit /b 1
)
git push origin "refs/tags/%TAG_NAME%" --force
if errorlevel 1 (
    echo.
    echo [CANH BAO] Khong day duoc tag %TAG_NAME% len GitHub.
    pause
    exit /b 1
)

echo.
echo ====================================================================
echo   DA DAY THANH CONG LEN GITHUB!
echo   - Ma nguon      : https://github.com/ngd7320/sithoitrang60
echo   - GitHub Actions: https://github.com/ngd7320/sithoitrang60/actions
echo   - Ban phat hanh : https://github.com/ngd7320/sithoitrang60/releases
echo.
echo   Sau ~1-2 phut, GitHub Actions se tu dong build & dang 3 file:
echo     SiThoiTrang60_Setup.exe, SiThoiTrang60_Portable.zip, latest.json
echo   de toan bo may khach hang tu dong cap nhat tu xa 1-click!
echo ====================================================================
pause
