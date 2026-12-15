<#
.SYNOPSIS
    Generates MeNote application icons (build\appicon.png, frontend\src\assets\brand.png,
    and multi-size build\windows\icon.ico) from img\windows_icon.png.
#>
param(
    [string]$RootDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path,
    [string]$SourcePng = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

if ([string]::IsNullOrWhiteSpace($SourcePng)) {
    $SourcePng = Join-Path $RootDir 'img\windows_icon.png'
}

if (-not (Test-Path $SourcePng)) {
    throw "Source icon not found: $SourcePng"
}

function New-ResizedSquareBitmap {
    param(
        [System.Drawing.Image]$Source,
        [int]$Size
    )

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    $srcW = [double]$Source.Width
    $srcH = [double]$Source.Height
    $scale = [Math]::Min($Size / $srcW, $Size / $srcH)
    $drawW = [int][Math]::Round($srcW * $scale)
    $drawH = [int][Math]::Round($srcH * $scale)
    $drawX = [int][Math]::Floor(($Size - $drawW) / 2.0)
    $drawY = [int][Math]::Floor(($Size - $drawH) / 2.0)

    $destRect = New-Object System.Drawing.Rectangle($drawX, $drawY, $drawW, $drawH)
    $wrapAttr = New-Object System.Drawing.Imaging.ImageAttributes
    $wrapAttr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)

    $g.DrawImage(
        $Source,
        $destRect,
        0,
        0,
        $Source.Width,
        $Source.Height,
        [System.Drawing.GraphicsUnit]::Pixel,
        $wrapAttr
    )

    $wrapAttr.Dispose()
    $g.Dispose()
    return $bmp
}

function Write-MultiSizeIco {
    param(
        [System.Drawing.Image]$Source,
        [string]$IcoPath,
        [int[]]$Sizes
    )

    $pngBuffers = New-Object System.Collections.ArrayList
    foreach ($sz in $Sizes) {
        $bmp = New-ResizedSquareBitmap -Source $Source -Size $sz
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        [void]$pngBuffers.Add(@($sz, $ms.ToArray()))
        $ms.Dispose()
        $bmp.Dispose()
    }

    $fs = [System.IO.File]::Open($IcoPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    $bw = New-Object System.IO.BinaryWriter($fs)

    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]$pngBuffers.Count)

    $offset = 6 + (16 * $pngBuffers.Count)
    foreach ($entry in $pngBuffers) {
        $sz = [int]$entry[0]
        $bytes = [byte[]]$entry[1]
        $dim = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
        $bw.Write($dim)
        $bw.Write($dim)
        $bw.Write([byte]0)
        $bw.Write([byte]0)
        $bw.Write([UInt16]1)
        $bw.Write([UInt16]32)
        $bw.Write([UInt32]$bytes.Length)
        $bw.Write([UInt32]$offset)
        $offset += $bytes.Length
    }

    foreach ($entry in $pngBuffers) {
        $bytes = [byte[]]$entry[1]
        $bw.Write($bytes)
    }

    $bw.Flush()
    $bw.Dispose()
    $fs.Dispose()
}

$buildDir = Join-Path $RootDir 'build'
$winBuildDir = Join-Path $buildDir 'windows'
$feAssetsDir = Join-Path $RootDir 'frontend\src\assets'

New-Item -ItemType Directory -Force -Path $buildDir | Out-Null
New-Item -ItemType Directory -Force -Path $winBuildDir | Out-Null
New-Item -ItemType Directory -Force -Path $feAssetsDir | Out-Null

$appIconPng = Join-Path $buildDir 'appicon.png'
$brandPng = Join-Path $feAssetsDir 'brand.png'
$winIco = Join-Path $winBuildDir 'icon.ico'

$srcImg = [System.Drawing.Image]::FromFile($SourcePng)
try {
    Write-Host "Source PNG : $SourcePng ($($srcImg.Width)x$($srcImg.Height))"

    $appBmp = New-ResizedSquareBitmap -Source $srcImg -Size 512
    $appBmp.Save($appIconPng, [System.Drawing.Imaging.ImageFormat]::Png)
    $appBmp.Dispose()

    $brandBmp = New-ResizedSquareBitmap -Source $srcImg -Size 256
    $brandBmp.Save($brandPng, [System.Drawing.Imaging.ImageFormat]::Png)
    $brandBmp.Dispose()

    Write-MultiSizeIco -Source $srcImg -IcoPath $winIco -Sizes @(16, 24, 32, 48, 64, 128, 256)
} finally {
    $srcImg.Dispose()
}

Write-Host "Generated PNG: $appIconPng"
Write-Host "Generated PNG: $brandPng"
Write-Host "Generated ICO: $winIco"
