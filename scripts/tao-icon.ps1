# Tao bieu tuong (Icon) thoi trang 6.0 (.ico da kich thuoc + .png 256x256)
# Hoan toan dung .NET System.Drawing co san tren Windows, khong can cai them cong cu.

param(
    [string]$OutDir = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$RootDir = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $RootDir 'assets'
}
if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

function New-RoundedRectPath {
    param([float]$X, [float]$Y, [float]$W, [float]$H, [float]$R)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    [float]$d = $R * 2.0
    $path.AddArc([float]$X, [float]$Y, $d, $d, [float]180, [float]90)
    $path.AddArc([float]($X + $W - $d), [float]$Y, $d, $d, [float]270, [float]90)
    $path.AddArc([float]($X + $W - $d), [float]($Y + $H - $d), $d, $d, [float]0, [float]90)
    $path.AddArc([float]$X, [float]($Y + $H - $d), $d, $d, [float]90, [float]90)
    $path.CloseFigure()
    return $path
}

function New-FashionBitmap {
    param([int]$Size)
    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    [float]$s = $Size
    [float]$pad = $s * 0.055
    [float]$box = $s - ($pad * 2.0)
    [float]$rad = $s * 0.24

    # Nen gradient Rose -> Violet -> Indigo (Haute Fashion 6.0)
    $bgPath = New-RoundedRectPath -X $pad -Y $pad -W $box -H $box -R $rad
    $gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF($pad, $pad)),
        (New-Object System.Drawing.PointF([float]($pad + $box), [float]($pad + $box))),
        [System.Drawing.Color]::FromArgb(255, 236, 72, 153),
        [System.Drawing.Color]::FromArgb(255, 109, 40, 217)
    )
    $cb = New-Object System.Drawing.Drawing2D.ColorBlend
    $cb.Colors = [System.Drawing.Color[]]@(
        [System.Drawing.Color]::FromArgb(255, 244, 63, 148),
        [System.Drawing.Color]::FromArgb(255, 168, 85, 247),
        [System.Drawing.Color]::FromArgb(255, 79, 70, 229)
    )
    $cb.Positions = [float[]]@(0.0, 0.55, 1.0)
    $gradBrush.InterpolationColors = $cb
    $g.FillPath($gradBrush, $bgPath)

    # Lop anh sang kinh 6.0 o phan tren
    $g.SetClip($bgPath)
    $glossBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF([float]0, $pad)),
        (New-Object System.Drawing.PointF([float]0, [float]($pad + $box * 0.55))),
        [System.Drawing.Color]::FromArgb(72, 255, 255, 255),
        [System.Drawing.Color]::FromArgb(0, 255, 255, 255)
    )
    $g.FillEllipse($glossBrush, [float](-$s * 0.15), [float](-$s * 0.22), [float]($s * 1.3), [float]($s * 0.72))
    $g.ResetClip()

    # Vien sang nhe quanh huy hieu
    [float]$borderW = [Math]::Max(1.0, $s * 0.02)
    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 255, 255, 255), $borderW)
    $g.DrawPath($borderPen, $bgPath)

    # Bieu tuong moc ao thoi trang sac net mau trang
    [float]$strokeW = [Math]::Max(1.6, $s * 0.075)
    $hangerPen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, $strokeW)
    $hangerPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $hangerPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $hangerPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

    # Moc cong phia tren
    $hookPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    [float]$hookD = $s * 0.17
    [float]$hookX = ($s - $hookD) / 2.0
    [float]$hookY = $s * 0.205
    $hookPath.AddArc($hookX, $hookY, $hookD, $hookD, [float]195, [float]240)
    $g.DrawPath($hangerPen, $hookPath)

    # Co moc noi xuong vai
    [float]$neckTopY = $hookY + $hookD * 0.92
    [float]$neckBotY = $s * 0.445
    $g.DrawLine($hangerPen, [float]($s * 0.5), $neckTopY, [float]($s * 0.5), $neckBotY)

    # Tam giac vai moc ao bo tron
    $bodyPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    [float]$leftX  = $s * 0.20
    [float]$rightX = $s * 0.80
    [float]$baseY  = $s * 0.685
    $bodyPath.AddLine([float]($s * 0.5), $neckBotY, $rightX, $baseY)
    $bodyPath.AddLine($rightX, $baseY, $leftX, $baseY)
    $bodyPath.CloseFigure()
    $g.DrawPath($hangerPen, $bodyPath)

    # Nhan vang champagne kim cuong 6.0 nho o goc tren phai
    if ($Size -ge 32) {
        [float]$cx = $s * 0.77
        [float]$cy = $s * 0.25
        [float]$r1 = $s * 0.075
        [float]$r2 = $s * 0.025
        [System.Drawing.PointF[]]$starPts = @(
            (New-Object System.Drawing.PointF($cx, [float]($cy - $r1))),
            (New-Object System.Drawing.PointF([float]($cx + $r2), [float]($cy - $r2))),
            (New-Object System.Drawing.PointF([float]($cx + $r1), $cy)),
            (New-Object System.Drawing.PointF([float]($cx + $r2), [float]($cy + $r2))),
            (New-Object System.Drawing.PointF($cx, [float]($cy + $r1))),
            (New-Object System.Drawing.PointF([float]($cx - $r2), [float]($cy + $r2))),
            (New-Object System.Drawing.PointF([float]($cx - $r1), $cy)),
            (New-Object System.Drawing.PointF([float]($cx - $r2), [float]($cy - $r2)))
        )
        $goldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 253, 224, 71))
        $g.FillPolygon($goldBrush, $starPts)
        $goldBrush.Dispose()
    }

    $hookPath.Dispose()
    $bodyPath.Dispose()
    $hangerPen.Dispose()
    $borderPen.Dispose()
    $glossBrush.Dispose()
    $gradBrush.Dispose()
    $bgPath.Dispose()
    $g.Dispose()
    return $bmp
}

$sizes = @(16, 32, 48, 256)
$pngBuffers = @()

foreach ($sz in $sizes) {
    $bmp = New-FashionBitmap -Size $sz
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    [byte[]]$bytes = $ms.ToArray()
    $pngBuffers += ,@{ Size = $sz; Bytes = $bytes }

    if ($sz -eq 256) {
        $pngPath = Join-Path $OutDir 'siquanao60.png'
        [System.IO.File]::WriteAllBytes($pngPath, $bytes)
    }

    $ms.Dispose()
    $bmp.Dispose()
}

$icoPath = Join-Path $OutDir 'siquanao60.ico'
$fs = [System.IO.File]::Open($icoPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
$bw = New-Object System.IO.BinaryWriter($fs)
try {
    # ICONDIR header
    $bw.Write([uint16]0)
    $bw.Write([uint16]1)
    $bw.Write([uint16]$pngBuffers.Count)

    # ICONDIRENTRY table
    [uint32]$offset = 6 + (16 * $pngBuffers.Count)
    foreach ($entry in $pngBuffers) {
        $dim = if ($entry.Size -ge 256) { [byte]0 } else { [byte]$entry.Size }
        $bw.Write($dim)
        $bw.Write($dim)
        $bw.Write([byte]0)
        $bw.Write([byte]0)
        $bw.Write([uint16]1)
        $bw.Write([uint16]32)
        $bw.Write([uint32]$entry.Bytes.Length)
        $bw.Write([uint32]$offset)
        $offset += [uint32]$entry.Bytes.Length
    }

    # PNG payloads
    foreach ($entry in $pngBuffers) {
        $bw.Write([byte[]]$entry.Bytes)
    }
}
finally {
    $bw.Dispose()
    $fs.Dispose()
}

Write-Host "Da tao bieu tuong: $icoPath"
