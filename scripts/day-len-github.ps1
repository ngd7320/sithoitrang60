# Si Thoi Trang 6.0 - Tro ly day ma nguon & phat hanh tu dong len GitHub Releases
# 100% pure ASCII - tuong thich hoan toan voi Windows PowerShell 5.1

$ErrorActionPreference = 'Continue'
$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $RootDir

$RepoUrl = 'https://github.com/ngd7320/sithoitrang60.git'
$RepoWeb = 'https://github.com/ngd7320/sithoitrang60'
$TokenUrl = 'https://github.com/settings/tokens/new?scopes=repo,workflow&description=SiThoiTrang60'

Write-Host '===================================================================='
Write-Host '  SI THOI TRANG 6.0 - DAY MA NGUON & PHAT HANH LEN GITHUB RELEASES'
Write-Host '===================================================================='
Write-Host ''
Write-Host "Repository: $RepoUrl"
Write-Host ''

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host '[LOI] Khong tim thay Git tren may tinh nay. Hay cai Git for Windows truoc.' -ForegroundColor Red
    Read-Host 'Nhan Enter de dong'
    exit 1
}

# Doc phien ban hien tai tu version.json
$AppVer = '6.6.0'
$verFile = Join-Path $RootDir 'version.json'
if (Test-Path -LiteralPath $verFile -PathType Leaf) {
    try {
        $vj = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        if ($vj.version) { $AppVer = [string]$vj.version }
    } catch {}
}
$TagName = "v$AppVer"

Write-Host "[1/3] Kiem tra thay doi & commit (Phien ban: $TagName)..."
git add -A | Out-Null
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    git commit -m "Release ${TagName}: Cap nhat Si Thoi Trang 6.0"
} else {
    Write-Host '  - Khong co thay doi moi can commit.'
}

Write-Host "[2/3] Cap nhat tag phien ban $TagName..."
git tag -f -a $TagName -m "Si Thoi Trang 6.0 $TagName"

function Invoke-PushAll {
    param([string]$ExtraUrl = '')
    $target = if ([string]::IsNullOrWhiteSpace($ExtraUrl)) { 'origin' } else { $ExtraUrl }

    Write-Host ''
    Write-Host "  -> Dang day nhanh main len GitHub..."
    & git push -u $target main
    if ($LASTEXITCODE -ne 0) {
        return 'main_failed'
    }

    Write-Host "  -> Dang day tag $TagName len GitHub..."
    & git push $target "refs/tags/$TagName" --force
    if ($LASTEXITCODE -ne 0) {
        return 'tag_failed'
    }
    return 'ok'
}

Write-Host ''
Write-Host "[3/3] Dang day nhanh main va tag $TagName len GitHub..."
Write-Host '  (Neu cua so "Sign in with your browser" bat len, hay bam dang nhap tai khoan ngd7320!)'

$status = Invoke-PushAll

if ($status -ne 'ok') {
    Write-Host ''
    Write-Host '====================================================================' -ForegroundColor Yellow
    Write-Host '[CANH BAO] Chua day duoc len GitHub (co the may chua dang nhap GitHub' -ForegroundColor Yellow
    Write-Host '           hoac tai khoan dang nhap thieu quyen repo / workflow).' -ForegroundColor Yellow
    Write-Host '====================================================================' -ForegroundColor Yellow
    Write-Host ''
    Write-Host 'Chon cach xu ly nhanh:'
    Write-Host '  [1] Xoa phien dang nhap cu & mo lai cua so dang nhap trinh duyet GitHub'
    Write-Host '  [2] Dung GitHub Token (PAT) - Mo san link tao Token va dan vao day (CHAC CHAN THANH CONG)'
    Write-Host '  [3] Thoat'
    Write-Host ''
    $choice = Read-Host 'Nhap so (1, 2 hoac 3) roi bam Enter'

    if ($choice -eq '1') {
        Write-Host 'Dang xoa phien dang nhap GitHub cu trong Windows Credential Manager...'
        "protocol=https`nhost=github.com`n`n" | & git credential reject 2>$null
        Write-Host 'Dang thu day lai - hay chon "Sign in with your browser" khi cua so hien len...'
        $status = Invoke-PushAll
    } elseif ($choice -eq '2') {
        Write-Host ''
        Write-Host 'Dang mo trang tao GitHub Token tren trinh duyet...'
        Write-Host "Link: $TokenUrl"
        Write-Host 'Huong dan 3 giay:'
        Write-Host '  1) Dang nhap tai khoan ngd7320 tren trinh duyet'
        Write-Host '  2) Kiem tra da tich 2 o: [repo] va [workflow]'
        Write-Host '  3) Cuon xuong bam nut xanh "Generate token" -> Copy chuoi bat dau bang ghp_...'
        Write-Host ''
        try { Start-Process $TokenUrl } catch {}

        $secToken = Read-Host 'Dan GitHub Token (ghp_...) vao day roi bam Enter' -AsSecureString
        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secToken)
        try {
            $plainToken = ([System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)).Trim()
        } finally {
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }

        if ([string]::IsNullOrWhiteSpace($plainToken)) {
            Write-Host '[LOI] Ban chua dan Token.' -ForegroundColor Red
            Read-Host 'Nhan Enter de dong'
            exit 1
        }

        # Luu an toan vao Windows Credential Manager (KHONG luu vao file code)
        $credPayload = "protocol=https`nhost=github.com`nusername=ngd7320`npassword=$plainToken`n`n"
        $credPayload | & git credential approve 2>$null

        $status = Invoke-PushAll
        if ($status -ne 'ok') {
            # Du phong neu credential helper bi chan: day truc tiep khong luu token vao .git/config
            $tmpUrl = "https://ngd7320:$plainToken@github.com/ngd7320/sithoitrang60.git"
            $status = Invoke-PushAll -ExtraUrl $tmpUrl
        }
        $plainToken = ''
    }
}

if ($status -ne 'ok') {
    Write-Host ''
    Write-Host '[LOI] Van chua day duoc len GitHub. Kiem tra lai ket noi Internet hoac quyen tai khoan ngd7320.' -ForegroundColor Red
    Read-Host 'Nhan Enter de dong'
    exit 1
}

Write-Host ''
Write-Host '====================================================================' -ForegroundColor Green
Write-Host '  DA DAY THANH CONG LEN GITHUB!' -ForegroundColor Green
Write-Host "  - Ma nguon      : $RepoWeb"
Write-Host "  - GitHub Actions: $RepoWeb/actions"
Write-Host "  - Ban phat hanh : $RepoWeb/releases"
Write-Host ''
Write-Host '  Sau ~1-2 phut, GitHub Actions se tu dong build & dang 3 file:'
Write-Host '    SiThoiTrang60_Setup.exe, SiThoiTrang60_Portable.zip, latest.json'
Write-Host '  de toan bo may khach hang tu dong cap nhat tu xa 1-click!'
Write-Host '====================================================================' -ForegroundColor Green
Write-Host ''
$openWeb = Read-Host 'Bam Enter de mo trang theo doi GitHub Actions (hoac go N de bo qua)'
if ($openWeb -ne 'N' -and $openWeb -ne 'n') {
    try { Start-Process "$RepoWeb/actions" } catch {}
}
exit 0
