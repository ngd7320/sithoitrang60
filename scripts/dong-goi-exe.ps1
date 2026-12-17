# Dong goi phan mem Si Thoi Trang 6.0 thanh:
# 1. File cai dat giao dien Windows chuan (.EXE) co icon thoi trang 6.0: dist\SiThoiTrang60_Setup.exe
# 2. Ban chay ngay khong can cai dat (Portable ZIP): dist\SiThoiTrang60_Portable.zip
# Su dung .NET Framework C# compiler (csc.exe) co san tren Windows 10/11 (du phong IExpress).

param(
    [string]$RootDir = '',
    [string]$Version = '',
    [string]$BaseUrl = '',
    [switch]$NoExplorer
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

if ([string]::IsNullOrWhiteSpace($RootDir)) {
    $RootDir = Split-Path -Parent $PSScriptRoot
}
$RootDir = $RootDir.TrimEnd('\')

$Utf8NoBom    = New-Object System.Text.UTF8Encoding($false)
$distDir      = Join-Path $RootDir 'dist'
$outExe       = Join-Path $distDir 'SiThoiTrang60_Setup.exe'
$outPortable  = Join-Path $distDir 'SiThoiTrang60_Portable.zip'
$outManifest  = Join-Path $distDir 'latest.json'
$workDir      = Join-Path $env:TEMP ('SiThoiTrang60_Build_' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$stageDir     = Join-Path $workDir 'stage'
$assetsDir    = Join-Path $RootDir 'assets'

# Doc thong tin phien ban tu version.json va release-config.json
$verInfo = [ordered]@{
    appName            = 'Si Thoi Trang 6.0'
    version            = '6.5.0'
    buildDate          = (Get-Date).ToString('yyyy-MM-dd')
    channel            = 'stable'
    defaultManifestUrl = ''
    notes              = @()
}
$verFile = Join-Path $RootDir 'version.json'
if (Test-Path -LiteralPath $verFile -PathType Leaf) {
    try {
        $parsedVer = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        if ($parsedVer.appName) { $verInfo.appName = [string]$parsedVer.appName }
        if ($parsedVer.version) { $verInfo.version = [string]$parsedVer.version }
        if ($parsedVer.channel) { $verInfo.channel = [string]$parsedVer.channel }
        if ($parsedVer.defaultManifestUrl) { $verInfo.defaultManifestUrl = [string]$parsedVer.defaultManifestUrl }
        if ($parsedVer.notes) { $verInfo.notes = @($parsedVer.notes) }
    } catch {}
}

$relCfgFile = Join-Path $RootDir 'release-config.json'
$releaseBaseUrl = ''
if (Test-Path -LiteralPath $relCfgFile -PathType Leaf) {
    try {
        $relCfg = [System.IO.File]::ReadAllText($relCfgFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        if ($relCfg.version) { $verInfo.version = [string]$relCfg.version }
        if ($relCfg.channel) { $verInfo.channel = [string]$relCfg.channel }
        if ($relCfg.releaseBaseUrl) { $releaseBaseUrl = ([string]$relCfg.releaseBaseUrl).TrimEnd('/') }
    } catch {}
}
if (-not [string]::IsNullOrWhiteSpace($Version)) { $verInfo.version = $Version.Trim() }
if (-not [string]::IsNullOrWhiteSpace($BaseUrl)) { $releaseBaseUrl = $BaseUrl.Trim().TrimEnd('/') }
if (-not [string]::IsNullOrWhiteSpace($releaseBaseUrl) -and [string]::IsNullOrWhiteSpace($verInfo.defaultManifestUrl)) {
    $verInfo.defaultManifestUrl = "$releaseBaseUrl/latest.json"
}

if (-not (Test-Path -LiteralPath $distDir)) {
    New-Item -ItemType Directory -Path $distDir -Force | Out-Null
}
foreach ($old in @($outExe, $outPortable, $outManifest)) {
    if (Test-Path -LiteralPath $old) {
        Remove-Item -LiteralPath $old -Force
    }
}
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

try {
    Write-Host '[1/4] Dang tao bieu tuong thoi trang 6.0 (assets\siquanao60.ico)...'
    $iconScript = Join-Path $RootDir 'scripts\tao-icon.ps1'
    if (Test-Path -LiteralPath $iconScript) {
        & $iconScript -OutDir $assetsDir
    }
    $icoPath = Join-Path $assetsDir 'siquanao60.ico'

    Write-Host '[2/4] Dang gom tep nguon ung dung (khong gom du lieu ca nhan data\)...'
    foreach ($folder in @('web', 'server', 'scripts', 'assets')) {
        $src = Join-Path $RootDir $folder
        if (Test-Path -LiteralPath $src) {
            Copy-Item -LiteralPath $src -Destination (Join-Path $stageDir $folder) -Recurse -Force
        }
    }

    # Tim trinh bien dich .NET C# co san tren Windows
    $cscCandidates = @(
        (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
        (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
    )
    $cscPath = $cscCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1

    # Bien dich trinh khoi dong nhanh native (SiThoiTrang60.exe) vao stage & thu muc goc
    $launcherCs = Join-Path $RootDir 'scripts\LauncherTemplate.cs'
    $stagedLauncher = Join-Path $stageDir 'SiThoiTrang60.exe'
    $rootLauncher = Join-Path $RootDir 'SiThoiTrang60.exe'
    if ($cscPath -and (Test-Path -LiteralPath $launcherCs)) {
        Write-Host '[2.5/4] Dang bien dich trinh khoi dong nhanh (SiThoiTrang60.exe)...'
        $lArgs = @(
            '/nologo',
            '/optimize+',
            '/target:winexe',
            '/codepage:65001',
            ('/out:' + $stagedLauncher),
            '/reference:System.dll'
        )
        if (Test-Path -LiteralPath $icoPath) {
            $lArgs += ('/win32icon:' + $icoPath)
        }
        $lArgs += $launcherCs
        $lOut = & $cscPath @lArgs 2>&1
        if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $stagedLauncher)) {
            Copy-Item -LiteralPath $stagedLauncher -Destination $rootLauncher -Force -ErrorAction SilentlyContinue
        } else {
            Write-Warning ("Khong bien dich duoc Launcher: " + ($lOut -join ' '))
        }
    }

    $rootFiles = @(
        'MoPhanMemBanSi.bat',
        'MoPhanMemBanSi_AnCuaSo.vbs',
        'TaoShortcutDesktop.bat',
        'CaiDatPhanMem.bat',
        'GoCaiDatPhanMem.bat',
        'README.md'
    )
    foreach ($f in $rootFiles) {
        $srcFile = Join-Path $RootDir $f
        if (Test-Path -LiteralPath $srcFile) {
            Copy-Item -LiteralPath $srcFile -Destination (Join-Path $stageDir $f) -Force
        }
    }
    # Ghi version.json chuan vao goi phat hanh (kem defaultManifestUrl neu da cau hinh)
    $stagedVerJson = $verInfo | ConvertTo-Json -Depth 5
    [System.IO.File]::WriteAllText((Join-Path $stageDir 'version.json'), $stagedVerJson, $Utf8NoBom)

    Write-Host '[3/4] Dang nen goi ung dung (payload.zip & SiThoiTrang60_Portable.zip)...'
    $zipPath = Join-Path $workDir 'payload.zip'
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
    if (-not (Test-Path -LiteralPath $zipPath)) {
        throw 'Khong tao duoc payload.zip'
    }
    Copy-Item -LiteralPath $zipPath -Destination $outPortable -Force

    $templateCs = Join-Path $RootDir 'scripts\InstallerTemplate.cs'

    if ($cscPath -and (Test-Path -LiteralPath $templateCs)) {
        Write-Host "[4/4] Dang bien dich bo cai dat giao dien Windows (.EXE) bang .NET..."
        $cscArgs = @(
            '/nologo',
            '/optimize+',
            '/target:winexe',
            '/codepage:65001',
            '/utf8output',
            ('/out:' + $outExe),
            ('/resource:' + $zipPath + ',SiThoiTrang60.payload.zip'),
            '/reference:System.dll',
            '/reference:System.Core.dll',
            '/reference:System.Drawing.dll',
            '/reference:System.Windows.Forms.dll',
            '/reference:System.IO.Compression.dll',
            '/reference:System.IO.Compression.FileSystem.dll'
        )
        if (Test-Path -LiteralPath $icoPath) {
            $cscArgs += ('/win32icon:' + $icoPath)
        }
        $cscArgs += $templateCs

        $output = & $cscPath @cscArgs 2>&1
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $outExe)) {
            throw ("Bien dich .EXE that bai: " + ($output -join "`n"))
        }
    } else {
        Write-Host '[4/4] Khong tim thay .NET csc.exe, chuyen sang dong goi bang Windows IExpress...'
        $iexpressPath = Join-Path $env:SystemRoot 'System32\iexpress.exe'
        if (-not (Test-Path -LiteralPath $iexpressPath)) {
            throw 'Khong tim thay csc.exe lan iexpress.exe tren he thong.'
        }

        $setupCmdLines = @(
            '@echo off',
            'setlocal',
            'set "EXT=%TEMP%\SiThoiTrang60_Install_%RANDOM%"',
            'set "ZIP_SRC=%~dp0payload.zip"',
            'powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($env:ZIP_SRC, $env:EXT)"',
            'call "%EXT%\CaiDatPhanMem.bat" /FROM_EXE',
            'set "RC=%errorlevel%"',
            'rmdir /s /q "%EXT%" >nul 2>&1',
            'exit /b %RC%'
        )
        [System.IO.File]::WriteAllLines((Join-Path $workDir 'setup.cmd'), $setupCmdLines, [System.Text.Encoding]::ASCII)

        $sedLines = @(
            '[Version]',
            'Class=IEXPRESS',
            'SEDVersion=3',
            '[Options]',
            'PackagePurpose=InstallApp',
            'ShowInstallProgramWindow=1',
            'HideExtractAnimation=0',
            'UseLongFileName=1',
            'InsideCompressed=0',
            'CAB_FixedSize=0',
            'CAB_ResvCodeSigning=0',
            'RebootMode=N',
            'InstallPrompt=Ban co muon cai dat phan mem Si Thoi Trang 6.0 vao may tinh nay khong?',
            'DisplayLicense=',
            'FinishMessage=Da cai dat thanh cong Si Thoi Trang 6.0!',
            ('TargetName=' + $outExe),
            'FriendlyName=Si Thoi Trang 6.0 Setup',
            'AppLaunched=cmd /c setup.cmd',
            'PostInstallCmd=<None>',
            'AdminQuietInstCmd=',
            'UserQuietInstCmd=',
            'SourceFiles=SourceFiles',
            '[Strings]',
            'FILE0="setup.cmd"',
            'FILE1="payload.zip"',
            '[SourceFiles]',
            ('SourceFiles0=' + $workDir + '\'),
            '[SourceFiles0]',
            '%FILE0%=',
            '%FILE1%='
        )
        $sedPath = Join-Path $workDir 'packager.sed'
        [System.IO.File]::WriteAllLines($sedPath, $sedLines, [System.Text.Encoding]::ASCII)
        $proc = Start-Process -FilePath $iexpressPath -ArgumentList @('/N', '/Q', $sedPath) -Wait -PassThru
        if (-not (Test-Path -LiteralPath $outExe)) {
            throw "IExpress khong xuat ra file .EXE (Ma thoat: $($proc.ExitCode))"
        }
    }

    $exeKB = [Math]::Round((Get-Item -LiteralPath $outExe).Length / 1KB, 1)
    $zipKB = [Math]::Round((Get-Item -LiteralPath $outPortable).Length / 1KB, 1)
    $zipSha = (Get-FileHash -LiteralPath $outPortable -Algorithm SHA256).Hash.ToLowerInvariant()
    $exeSha = (Get-FileHash -LiteralPath $outExe -Algorithm SHA256).Hash.ToLowerInvariant()

    # Tao file manifest dist\latest.json de phat hanh cap nhat tu xa cho khach hang
    $pkgUrl = if ([string]::IsNullOrWhiteSpace($releaseBaseUrl)) { 'SiThoiTrang60_Portable.zip' } else { "$releaseBaseUrl/SiThoiTrang60_Portable.zip" }
    $instUrl = if ([string]::IsNullOrWhiteSpace($releaseBaseUrl)) { 'SiThoiTrang60_Setup.exe' } else { "$releaseBaseUrl/SiThoiTrang60_Setup.exe" }
    $manifestObj = [ordered]@{
        appName         = $verInfo.appName
        version         = $verInfo.version
        buildDate       = $verInfo.buildDate
        channel         = $verInfo.channel
        packageUrl      = $pkgUrl
        installerUrl    = $instUrl
        sha256          = $zipSha
        installerSha256 = $exeSha
        notes           = $verInfo.notes
    }
    [System.IO.File]::WriteAllText($outManifest, ($manifestObj | ConvertTo-Json -Depth 5), $Utf8NoBom)

    Write-Host ''
    Write-Host '====================================================================' -ForegroundColor Green
    Write-Host "  DONG GOI THANH CONG PHIEN BAN v$($verInfo.version)!" -ForegroundColor Green
    Write-Host "  1) Bo cai dat Windows (.EXE) : $outExe ($exeKB KB)" -ForegroundColor Green
    Write-Host "  2) Ban Portable (.ZIP)       : $outPortable ($zipKB KB)" -ForegroundColor Green
    Write-Host "  3) Manifest cap nhat tu xa   : $outManifest" -ForegroundColor Green
    Write-Host "     SHA-256 (ZIP)             : $zipSha" -ForegroundColor DarkGray
    Write-Host '====================================================================' -ForegroundColor Green
    if (-not $NoExplorer) {
        Start-Process -FilePath 'explorer.exe' -ArgumentList ('/select,"' + $outExe + '"')
    }
    exit 0
}
catch {
    Write-Host ''
    Write-Host "[LOI] Dong goi that bai: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    if (Test-Path -LiteralPath $workDir) {
        Remove-Item -LiteralPath $workDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
