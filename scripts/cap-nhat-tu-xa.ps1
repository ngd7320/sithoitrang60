# Si Thoi Trang 6.0 - Cong cu ap dung goi cap nhat (.ZIP) an toan, giu nguyen 100% du lieu data\
# Dung chung cho ca Node Server, PowerShell Server va cap nhat tu xa.

param(
    [Parameter(Mandatory = $true)][string]$ZipPath,
    [Parameter(Mandatory = $true)][string]$RootDir,
    [string]$DataDir = '',
    [string]$ExpectedSha256 = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$RootDir = $RootDir.TrimEnd('\')
if ([string]::IsNullOrWhiteSpace($DataDir)) {
    $DataDir = Join-Path $RootDir 'data'
}

if (-not (Test-Path -LiteralPath $ZipPath -PathType Leaf)) {
    throw "Khong tim thay file goi cap nhat: $ZipPath"
}

# 1. Kiem tra SHA-256 neu co trong manifest
$actualHash = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
if (-not [string]::IsNullOrWhiteSpace($ExpectedSha256)) {
    $normExpected = $ExpectedSha256.Trim().ToLowerInvariant()
    if ($actualHash -ne $normExpected) {
        throw "Ma kiem tra SHA-256 khong khop! File tai ve co the bi loi hoac bi thay doi."
    }
}

# 2. Giai nen vao thu muc tam de kiem tra tinh hop le truoc khi ghi de
$tempExtract = Join-Path $env:TEMP ('SiThoiTrang60_Upd_' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tempExtract -Force | Out-Null

try {
    [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $tempExtract)

    # Ho tro ca truong hop giai nen truc tiep co web\index.html hoac nam trong 1 thu muc con
    $sourceRoot = $tempExtract
    if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot 'web\index.html') -PathType Leaf)) {
        $subDirs = Get-ChildItem -LiteralPath $tempExtract -Directory
        if ($subDirs.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $subDirs[0].FullName 'web\index.html') -PathType Leaf)) {
            $sourceRoot = $subDirs[0].FullName
        } else {
            throw 'Goi .zip khong hop le (khong tim thay web\index.html ben trong goi cap nhat).'
        }
    }

    # 3. Sao luu du lieu data\db.json truoc khi cap nhat
    $backupName = ''
    $dbFile = Join-Path $DataDir 'db.json'
    $backupsDir = Join-Path $DataDir 'backups'
    if (Test-Path -LiteralPath $dbFile -PathType Leaf) {
        if (-not (Test-Path -LiteralPath $backupsDir)) {
            New-Item -ItemType Directory -Path $backupsDir -Force | Out-Null
        }
        $stamp = (Get-Date).ToString('yyyy-MM-dd_HH-mm-ss')
        $backupName = "db-pre-update-$stamp.json"
        Copy-Item -LiteralPath $dbFile -Destination (Join-Path $backupsDir $backupName) -Force
    }

    # Kiem tra xem phan server\ co thay doi khong
    $serverChanged = $false
    $srcServerDir = Join-Path $sourceRoot 'server'
    if (Test-Path -LiteralPath $srcServerDir -PathType Container) {
        foreach ($sf in (Get-ChildItem -LiteralPath $srcServerDir -File -Recurse)) {
            $rel = $sf.FullName.Substring($sourceRoot.Length).TrimStart('\')
            $destSf = Join-Path $RootDir $rel
            if (-not (Test-Path -LiteralPath $destSf)) {
                $serverChanged = $true
                break
            }
            $h1 = (Get-FileHash -LiteralPath $sf.FullName -Algorithm SHA256).Hash
            $h2 = (Get-FileHash -LiteralPath $destSf -Algorithm SHA256).Hash
            if ($h1 -ne $h2) {
                $serverChanged = $true
                break
            }
        }
    }

    # 4. Chi ghi de cac thu muc/tep ung dung — TUYET DOI KHONG CHAM VAO data\
    $allowedDirs = @('web', 'server', 'scripts', 'assets')
    foreach ($dirName in $allowedDirs) {
        $srcDir = Join-Path $sourceRoot $dirName
        if (Test-Path -LiteralPath $srcDir -PathType Container) {
            $dstDir = Join-Path $RootDir $dirName
            if (-not (Test-Path -LiteralPath $dstDir)) {
                New-Item -ItemType Directory -Path $dstDir -Force | Out-Null
            }
            Copy-Item -Path (Join-Path $srcDir '*') -Destination $dstDir -Recurse -Force
        }
    }

    $allowedRootFiles = @(
        'version.json',
        'release-config.json',
        'SiThoiTrang60.exe',
        'MoPhanMemBanSi.bat',
        'MoPhanMemBanSi_AnCuaSo.vbs',
        'TaoShortcutDesktop.bat',
        'CaiDatPhanMem.bat',
        'GoCaiDatPhanMem.bat',
        'README.md'
    )
    foreach ($rf in $allowedRootFiles) {
        $srcRf = Join-Path $sourceRoot $rf
        if (Test-Path -LiteralPath $srcRf -PathType Leaf) {
            try {
                Copy-Item -LiteralPath $srcRf -Destination (Join-Path $RootDir $rf) -Force
            } catch {
                # Neu file dang chay bi khoa, bo qua khong lam vo qua trinh cap nhat
            }
        }
    }

    # Doc phien ban moi sau cap nhat
    $newVersion = '6.1.0'
    $verFile = Join-Path $RootDir 'version.json'
    if (Test-Path -LiteralPath $verFile -PathType Leaf) {
        try {
            $vj = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
            if ($vj.version) { $newVersion = [string]$vj.version }
        } catch {}
    }

    $resultObj = @{
        ok             = $true
        updatedVersion = $newVersion
        sha256         = $actualHash
        backupFile     = $backupName
        serverChanged  = $serverChanged
    }
    Write-Output ($resultObj | ConvertTo-Json -Compress)
}
finally {
    if (Test-Path -LiteralPath $tempExtract) {
        Remove-Item -LiteralPath $tempExtract -Recurse -Force -ErrorAction SilentlyContinue
    }
}
