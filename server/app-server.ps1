# SiPro - Zero-Dependency Windows PowerShell Local Server
# Dung lam may chu du phong khi may tinh chua cai Node.js

param(
    [int]$Port = 3868,
    [string]$DataDir = ''
)

$ErrorActionPreference = 'Stop'

$RootDir    = Split-Path -Parent $PSScriptRoot
$WebDir     = Join-Path $RootDir 'web'
if ([string]::IsNullOrWhiteSpace($DataDir)) {
    if ($env:SIPRO_DATA_DIR) {
        $DataDir = $env:SIPRO_DATA_DIR
    } else {
        $DataDir = Join-Path $RootDir 'data'
    }
}
$ImagesDir  = Join-Path $DataDir 'images'
$BackupsDir = Join-Path $DataDir 'backups'
$DbFile     = Join-Path $DataDir 'db.json'
$Utf8NoBom  = New-Object System.Text.UTF8Encoding($false)

foreach ($d in @($DataDir, $ImagesDir, $BackupsDir)) {
    if (-not (Test-Path -LiteralPath $d)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
    }
}

$MimeMap = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.gif'  = 'image/gif'
    '.ico'  = 'image/x-icon'
}

$script:LastBackup = [DateTime]::MinValue
try {
    # Bat TLS 1.2 va TLS 1.3 (3072 | 12288) de ket noi on dinh toi GitHub HTTPS tren Windows 10/11
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor 12288
} catch {
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
}

function Invoke-HttpFetchBytes {
    param([string]$Url, [int]$TimeoutMs = 20000)
    $req = [System.Net.HttpWebRequest]::Create($Url)
    $req.Method = 'GET'
    $req.UserAgent = 'SiThoiTrang60-Updater/6.5'
    $req.Accept = 'application/vnd.github+json, application/json, */*'
    $req.AllowAutoRedirect = $true
    $req.MaximumAutomaticRedirections = 10
    $req.Timeout = $TimeoutMs
    $req.ReadWriteTimeout = $TimeoutMs
    $proxy = [System.Net.WebRequest]::GetSystemWebProxy()
    if ($proxy) {
        $proxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
        $req.Proxy = $proxy
    }
    try {
        $resp = $req.GetResponse()
    } catch [System.Net.WebException] {
        $code = 0
        if ($_.Exception.Response -is [System.Net.HttpWebResponse]) {
            $code = [int]$_.Exception.Response.StatusCode
        }
        $msg = if ($code -gt 0) { "May chu cap nhat phan hoi loi HTTP $code" } else { "Khong ket noi duoc toi may chu cap nhat: " + $_.Exception.Message }
        $ex = New-Object System.Exception($msg, $_.Exception)
        $ex.Data['StatusCode'] = $code
        throw $ex
    }
    try {
        $stream = $resp.GetResponseStream()
        $ms = New-Object System.IO.MemoryStream
        $stream.CopyTo($ms)
        return $ms.ToArray()
    } finally {
        $resp.Close()
    }
}

function Get-LocalVersionInfo {
    $fallback = @{
        appName            = 'Si Thoi Trang 6.0'
        version            = '6.5.0'
        buildDate          = ''
        channel            = 'stable'
        defaultManifestUrl = ''
        notes              = @()
    }
    $verFile = Join-Path $RootDir 'version.json'
    if (Test-Path -LiteralPath $verFile -PathType Leaf) {
        try {
            $parsed = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
            if ($parsed.appName) { $fallback.appName = [string]$parsed.appName }
            if ($parsed.version) { $fallback.version = [string]$parsed.version }
            if ($parsed.buildDate) { $fallback.buildDate = [string]$parsed.buildDate }
            if ($parsed.channel) { $fallback.channel = [string]$parsed.channel }
            if ($parsed.defaultManifestUrl) { $fallback.defaultManifestUrl = [string]$parsed.defaultManifestUrl }
            if ($parsed.notes) { $fallback.notes = @($parsed.notes) }
        } catch {}
    }
    return $fallback
}

function Compare-SemVer {
    param([string]$A, [string]$B)
    $pa = ($A -replace '^[vV]', '').Split('.') | ForEach-Object { $n = 0; [void][int]::TryParse($_, [ref]$n); $n }
    $pb = ($B -replace '^[vV]', '').Split('.') | ForEach-Object { $n = 0; [void][int]::TryParse($_, [ref]$n); $n }
    $len = [Math]::Max([Math]::Max($pa.Count, $pb.Count), 3)
    for ($i = 0; $i -lt $len; $i++) {
        $va = if ($i -lt $pa.Count) { $pa[$i] } else { 0 }
        $vb = if ($i -lt $pb.Count) { $pb[$i] } else { 0 }
        if ($va -gt $vb) { return 1 }
        if ($va -lt $vb) { return -1 }
    }
    return 0
}

function Send-TextResponse {
    param($Response, [int]$StatusCode, [string]$ContentType, [string]$Text)
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = $ContentType
    $Response.Headers.Add('Cache-Control', 'no-store')
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

function Send-FileResponse {
    param($Response, [string]$FilePath)
    if (-not (Test-Path -LiteralPath $FilePath -PathType Leaf)) {
        Send-TextResponse -Response $Response -StatusCode 404 -ContentType 'text/plain; charset=utf-8' -Text 'Not Found'
        return
    }
    $ext = [System.IO.Path]::GetExtension($FilePath).ToLowerInvariant()
    $mime = if ($MimeMap.ContainsKey($ext)) { $MimeMap[$ext] } else { 'application/octet-stream' }
    $bytes = [System.IO.File]::ReadAllBytes($FilePath)
    $Response.StatusCode = 200
    $Response.ContentType = $mime
    if ($ext -in @('.html', '.js', '.css')) {
        $Response.Headers.Add('Cache-Control', 'no-cache')
    }
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

function Read-BodyUtf8 {
    param($Request)
    $reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
    try {
        return $reader.ReadToEnd()
    } finally {
        $reader.Close()
    }
}

function Save-DbAtomic {
    param([string]$JsonText, [bool]$ForceBackup = $false)
    # Validate JSON structure before saving
    $null = $JsonText | ConvertFrom-Json

    $tmp = "$DbFile.tmp"
    [System.IO.File]::WriteAllText($tmp, $JsonText, $Utf8NoBom)
    Move-Item -LiteralPath $tmp -Destination $DbFile -Force

    $now = [DateTime]::Now
    if ($ForceBackup -or (($now - $script:LastBackup).TotalMinutes -ge 5)) {
        $script:LastBackup = $now
        try {
            $stamp = $now.ToString('yyyy-MM-dd_HH-mm-ss')
            $backupFile = Join-Path $BackupsDir "db-$stamp.json"
            [System.IO.File]::WriteAllText($backupFile, $JsonText, $Utf8NoBom)

            $existing = Get-ChildItem -LiteralPath $BackupsDir -Filter 'db-*.json' | Sort-Object Name
            if ($existing.Count -gt 30) {
                $toDelete = $existing | Select-Object -First ($existing.Count - 30)
                foreach ($f in $toDelete) { Remove-Item -LiteralPath $f.FullName -Force -ErrorAction SilentlyContinue }
            }
        } catch {
            # Ignore non-critical backup error
        }
    }
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
} catch {
    # Port already in use - another instance is already running
    exit 0
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response

        try {
            $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)
            $method = $req.HttpMethod

            if ($path -eq '/api/ping' -and $method -eq 'GET') {
                $ver = Get-LocalVersionInfo
                $obj = @{ ok = $true; mode = 'powershell'; version = $ver.version; dataDir = $DataDir } | ConvertTo-Json -Compress
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $obj
                continue
            }

            if ($path -eq '/api/version' -and $method -eq 'GET') {
                $ver = Get-LocalVersionInfo
                $obj = @{
                    ok                 = $true
                    appName            = $ver.appName
                    version            = $ver.version
                    buildDate          = $ver.buildDate
                    channel            = $ver.channel
                    defaultManifestUrl = $ver.defaultManifestUrl
                    notes              = $ver.notes
                    canAutoUpdate      = $true
                    rootDir            = $RootDir
                    dataDir            = $DataDir
                } | ConvertTo-Json -Depth 5 -Compress
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $obj
                continue
            }

            if ($path -eq '/api/update/check' -and $method -eq 'POST') {
                $body = Read-BodyUtf8 -Request $req
                $payload = if ([string]::IsNullOrWhiteSpace($body)) { @{} } else { $body | ConvertFrom-Json }
                $ver = Get-LocalVersionInfo
                $manifestUrl = if ($payload.manifestUrl) { [string]$payload.manifestUrl } else { [string]$ver.defaultManifestUrl }
                if ([string]::IsNullOrWhiteSpace($manifestUrl)) {
                    Send-TextResponse -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Text '{"ok":false,"error":"Chua cau hinh duong dan latest.json"}'
                    continue
                }
                $remote = $null
                try {
                    $rawBytes = Invoke-HttpFetchBytes -Url $manifestUrl -TimeoutMs 18000
                    $remoteText = ([System.Text.Encoding]::UTF8.GetString($rawBytes)).TrimStart([char]0xFEFF)
                    $remote = $remoteText | ConvertFrom-Json
                } catch {
                    $stCode = if ($_.Exception.Data -and $null -ne $_.Exception.Data['StatusCode']) { [int]$_.Exception.Data['StatusCode'] } else { 0 }
                    if ($stCode -eq 404 -and ($manifestUrl -match '^https://github\.com/([^/]+)/([^/]+)/releases/latest/download/')) {
                        $ghOwner = $Matches[1]
                        $ghRepo = $Matches[2]
                        try {
                            $apiBytes = Invoke-HttpFetchBytes -Url ("https://api.github.com/repos/$ghOwner/$ghRepo/releases/latest") -TimeoutMs 15000
                            $rel = ([System.Text.Encoding]::UTF8.GetString($apiBytes)).TrimStart([char]0xFEFF) | ConvertFrom-Json
                            $rawTag = if ($rel.tag_name) { [string]$rel.tag_name } else { [string]$ver.version }
                            $tagVer = $rawTag -replace '^[vV]', ''
                            $zipAsset = @($rel.assets) | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1
                            $exeAsset = @($rel.assets) | Where-Object { $_.name -match '\.exe$' } | Select-Object -First 1
                            $resp = @{
                                ok              = $true
                                currentVersion  = $ver.version
                                latestVersion   = $tagVer
                                hasUpdate       = ((Compare-SemVer -A $tagVer -B $ver.version) -gt 0)
                                buildDate       = if ($rel.published_at) { ([string]$rel.published_at).Substring(0, [Math]::Min(10, ([string]$rel.published_at).Length)) } else { '' }
                                notes           = if ($rel.body) { @(([string]$rel.body).Substring(0, [Math]::Min(400, ([string]$rel.body).Length))) } else { @() }
                                packageUrl      = if ($zipAsset) { [string]$zipAsset.browser_download_url } else { '' }
                                installerUrl    = if ($exeAsset) { [string]$exeAsset.browser_download_url } else { '' }
                                sha256          = ''
                                canAutoUpdate   = $true
                                connectedOnline = $true
                            } | ConvertTo-Json -Depth 5 -Compress
                            Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                            continue
                        } catch {
                            $apiCode = if ($_.Exception.Data -and $null -ne $_.Exception.Data['StatusCode']) { [int]$_.Exception.Data['StatusCode'] } else { 0 }
                            if ($apiCode -eq 404) {
                                $repoPublic = $false
                                try {
                                    $repoBytes = Invoke-HttpFetchBytes -Url ("https://api.github.com/repos/$ghOwner/$ghRepo") -TimeoutMs 12000
                                    if ($repoBytes -and $repoBytes.Length -gt 2) { $repoPublic = $true }
                                } catch {}
                                if ($repoPublic) {
                                    $resp = @{
                                        ok                  = $true
                                        currentVersion      = $ver.version
                                        latestVersion       = $ver.version
                                        hasUpdate           = $false
                                        releaseNotPublished = $true
                                        connectedOnline     = $true
                                        notes               = @('Da ket noi GitHub thanh cong, nhung chu phan mem chua dang ban phat hanh Release nao (can chay DayLenGitHub.bat).')
                                        packageUrl          = ''
                                        installerUrl        = ''
                                        sha256              = ''
                                        canAutoUpdate       = $true
                                    } | ConvertTo-Json -Depth 5 -Compress
                                    Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                                    continue
                                } else {
                                    $errObj = @{ ok = $false; repoPrivateOrInvalid = $true; error = 'Khong truy cap duoc kho GitHub (co the kho dang de che do Rieng tu/Private hoac sai duong dan). Hay chuyen kho sang Public va chay DayLenGitHub.bat.' } | ConvertTo-Json -Compress
                                    Send-TextResponse -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Text $errObj
                                    continue
                                }
                            }
                        }
                    }
                    throw
                }
                $latestVer = if ($remote.version) { [string]$remote.version } else { $ver.version }
                $baseUri = [System.Uri]$manifestUrl
                $pkgUrl = if ($remote.packageUrl) { (New-Object System.Uri($baseUri, [string]$remote.packageUrl)).AbsoluteUri } else { '' }
                $instUrl = if ($remote.installerUrl) { (New-Object System.Uri($baseUri, [string]$remote.installerUrl)).AbsoluteUri } else { '' }
                $resp = @{
                    ok              = $true
                    currentVersion  = $ver.version
                    latestVersion   = $latestVer
                    hasUpdate       = ((Compare-SemVer -A $latestVer -B $ver.version) -gt 0)
                    buildDate       = if ($remote.buildDate) { [string]$remote.buildDate } else { '' }
                    notes           = if ($remote.notes) { @($remote.notes) } else { @() }
                    packageUrl      = $pkgUrl
                    installerUrl    = $instUrl
                    sha256          = if ($remote.sha256) { [string]$remote.sha256 } else { '' }
                    canAutoUpdate   = $true
                    connectedOnline = $true
                } | ConvertTo-Json -Depth 5 -Compress
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                continue
            }

            if ($path -eq '/api/update/apply' -and $method -eq 'POST') {
                $body = Read-BodyUtf8 -Request $req
                $payload = $body | ConvertFrom-Json
                $tmpZip = Join-Path $env:TEMP ('SiThoiTrang60_pkg_' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.zip')
                try {
                    if ($payload.zipBase64) {
                        $zipBytes = [System.Convert]::FromBase64String([string]$payload.zipBase64)
                        [System.IO.File]::WriteAllBytes($tmpZip, $zipBytes)
                    } elseif ($payload.packageUrl) {
                        $pkgBytes = Invoke-HttpFetchBytes -Url ([string]$payload.packageUrl) -TimeoutMs 45000
                        [System.IO.File]::WriteAllBytes($tmpZip, $pkgBytes)
                    } else {
                        Send-TextResponse -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Text '{"ok":false,"error":"Thieu goi cap nhat .zip"}'
                        continue
                    }
                    $helperScript = Join-Path $RootDir 'scripts\cap-nhat-tu-xa.ps1'
                    $expSha = if ($payload.sha256) { [string]$payload.sha256 } else { '' }
                    $outJson = & $helperScript -ZipPath $tmpZip -RootDir $RootDir -DataDir $DataDir -ExpectedSha256 $expSha
                    Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text ([string]($outJson | Select-Object -Last 1))
                } finally {
                    if (Test-Path -LiteralPath $tmpZip) { Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue }
                }
                continue
            }

            if ($path -eq '/api/db' -and $method -eq 'GET') {
                if (-not (Test-Path -LiteralPath $DbFile)) {
                    Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text '{"exists":false,"data":null}'
                } else {
                    $raw = [System.IO.File]::ReadAllText($DbFile, [System.Text.Encoding]::UTF8)
                    $wrapped = '{"exists":true,"data":' + $raw + '}'
                    Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $wrapped
                }
                continue
            }

            if ($path -eq '/api/db' -and $method -eq 'POST') {
                $body = Read-BodyUtf8 -Request $req
                $forceBkp = $req.Url.Query -match 'backup=1'
                Save-DbAtomic -JsonText $body -ForceBackup $forceBkp
                $resp = @{ ok = $true; savedAt = ([DateTime]::UtcNow.ToString('o')) } | ConvertTo-Json -Compress
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                continue
            }

            if ($path -eq '/api/upload-image' -and $method -eq 'POST') {
                $body = Read-BodyUtf8 -Request $req
                $payload = $body | ConvertFrom-Json
                $dataUrl = [string]$payload.dataUrl
                if ($dataUrl -match '^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$') {
                    $ext = $Matches[1].ToLowerInvariant()
                    if ($ext -eq 'jpeg') { $ext = 'jpg' }
                    $b64 = $Matches[2]
                    $prefixName = ([string]$payload.prefix) -replace '[^a-zA-Z0-9_-]', ''
                    if ([string]::IsNullOrWhiteSpace($prefixName)) { $prefixName = 'sp' }
                    if ($prefixName.Length -gt 32) { $prefixName = $prefixName.Substring(0, 32) }
                    $fileName = "{0}_{1}_{2}.{3}" -f $prefixName, ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()), (Get-Random -Minimum 100 -Maximum 999), $ext
                    $destPath = Join-Path $ImagesDir $fileName
                    $imgBytes = [System.Convert]::FromBase64String($b64)
                    [System.IO.File]::WriteAllBytes($destPath, $imgBytes)
                    $resp = @{ ok = $true; url = "/images/$fileName" } | ConvertTo-Json -Compress
                    Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                } else {
                    Send-TextResponse -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Text '{"ok":false,"error":"Dinh dang anh khong hop le"}'
                }
                continue
            }

            if ($path -eq '/api/backups' -and $method -eq 'GET') {
                $items = @()
                if (Test-Path -LiteralPath $BackupsDir) {
                    $files = Get-ChildItem -LiteralPath $BackupsDir -Filter '*.json' | Sort-Object Name -Descending
                    foreach ($f in $files) {
                        $items += @{ name = $f.Name; size = $f.Length; mtime = $f.LastWriteTimeUtc.ToString('o') }
                    }
                }
                $resp = @{ ok = $true; backups = $items } | ConvertTo-Json -Depth 4 -Compress
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text $resp
                continue
            }

            if ($path -eq '/api/shutdown' -and $method -eq 'POST') {
                Send-TextResponse -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Text '{"ok":true}'
                break
            }

            if ($path.StartsWith('/images/')) {
                $safeName = [System.IO.Path]::GetFileName($path.Substring(8))
                $imgFile = Join-Path $ImagesDir $safeName
                Send-FileResponse -Response $res -FilePath $imgFile
                continue
            }

            $rel = if ($path -eq '/') { 'index.html' } else { $path.TrimStart('/').Replace('/', '\') }
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $WebDir $rel))
            $webRootFull = [System.IO.Path]::GetFullPath($WebDir)
            if (-not $fullPath.StartsWith($webRootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
                Send-TextResponse -Response $res -StatusCode 403 -ContentType 'text/plain; charset=utf-8' -Text 'Forbidden'
                continue
            }
            Send-FileResponse -Response $res -FilePath $fullPath
        } catch {
            $errJson = @{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
            try {
                Send-TextResponse -Response $res -StatusCode 500 -ContentType 'application/json; charset=utf-8' -Text $errJson
            } catch {}
        }
    }
} finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
}
