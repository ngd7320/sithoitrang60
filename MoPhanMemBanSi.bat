@echo off
setlocal EnableExtensions
chcp 65001 >nul
set "APP_DIR=%~dp0"
set "PORT=3868"
set "APP_URL=http://127.0.0.1:%PORT%"

:: Uu tien chay trinh khoi dong native SIEU NHANH (< 0.4s) neu co san
if exist "%APP_DIR%SiThoiTrang60.exe" (
    start "" "%APP_DIR%SiThoiTrang60.exe"
    exit /b 0
)

:: Kiem tra nhanh cong 3868 bang curl.exe (co san tren Windows 10/11, ~15ms)
where curl.exe >nul 2>&1
if %errorlevel%==0 (
    curl.exe -sf --connect-timeout 1 "%APP_URL%/api/ping" >nul 2>&1
    if %errorlevel%==0 goto OPEN_APP
)

:: Khoi dong may chu an bang Node.js hoac PowerShell + cho trong 1 tien trinh duy nhat
where node >nul 2>&1
if %errorlevel%==0 (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'node' -ArgumentList ([char]34 + $env:APP_DIR + 'server\server.js' + [char]34) -WindowStyle Hidden; $sw=[Diagnostics.Stopwatch]::StartNew(); while($sw.ElapsedMilliseconds -lt 6000){ try{$c=New-Object Net.Sockets.TcpClient('127.0.0.1',3868); $c.Close(); exit 0}catch{Start-Sleep -Milliseconds 35} }; exit 1" >nul 2>&1
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File', ($env:APP_DIR + 'server\app-server.ps1'), '-Port', $env:PORT) -WindowStyle Hidden; $sw=[Diagnostics.Stopwatch]::StartNew(); while($sw.ElapsedMilliseconds -lt 8000){ try{$c=New-Object Net.Sockets.TcpClient('127.0.0.1',3868); $c.Close(); exit 0}catch{Start-Sleep -Milliseconds 50} }; exit 1" >nul 2>&1
)
if %errorlevel%==0 goto OPEN_APP
goto FALLBACK_FILE

:OPEN_APP
:: Mo duoi dang cua so phan mem desktop doc lap (Edge / Chrome App Mode)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%APP_URL% --window-size=1380,840
    exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%APP_URL% --window-size=1380,840
    exit /b 0
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%APP_URL% --window-size=1380,840
    exit /b 0
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app=%APP_URL% --window-size=1380,840
    exit /b 0
)
start "" "%APP_URL%"
exit /b 0

:FALLBACK_FILE
:: Du phong: mo truc tiep file giao dien offline (luu bang IndexedDB)
start "" "%APP_DIR%web\index.html"
exit /b 0
