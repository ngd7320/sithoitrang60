@echo off
setlocal EnableExtensions
chcp 65001 >nul
set "APP_DIR=%~dp0"
set "PORT=3868"
set "APP_URL=http://127.0.0.1:%PORT%"

:: Kiem tra xem may chu cuc bo da chay chua
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/ping' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 goto OPEN_APP

:: Uu tien dung Node.js neu may tinh da cai, neu khong dung PowerShell co san tren Windows
where node >nul 2>&1
if %errorlevel%==0 (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'node' -ArgumentList ([char]34 + $env:APP_DIR + 'server\server.js' + [char]34) -WindowStyle Hidden"
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File', ($env:APP_DIR + 'server\app-server.ps1'), '-Port', $env:PORT) -WindowStyle Hidden"
)

:: Cho may chu san sang (toi da ~8 giay)
set /a TRIES=0
:WAIT_LOOP
set /a TRIES+=1
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/ping' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 goto OPEN_APP
if %TRIES% GEQ 16 goto FALLBACK_FILE
powershell -NoProfile -Command "Start-Sleep -Milliseconds 500" >nul 2>&1
goto WAIT_LOOP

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
