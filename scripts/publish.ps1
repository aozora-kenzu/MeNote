<#
.SYNOPSIS
    Builds frontend assets, runs Go unit tests, compiles MeNote as a portable Windows win-x64
    executable, and generates its SHA-256 checksum file in dist\win-x64\.
#>
param(
    [string]$Runtime = 'win-x64',
    [switch]$SkipTests
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$rootDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$distDir = Join-Path $rootDir "dist\$Runtime"
$exePath = Join-Path $distDir 'MeNote.exe'
$shaPath = Join-Path $distDir 'MeNote.exe.sha256'
$wailsBuiltExe = Join-Path $rootDir 'build\bin\MeNote.exe'

Write-Host '============================================================'
Write-Host ' MeNote Portable Build & Publish'
Write-Host '============================================================'

Push-Location $rootDir
try {
    Write-Host '[1/4] Building frontend assets...'
    & npm --prefix frontend run build
    if ($LASTEXITCODE -ne 0) {
        throw "Frontend build failed with exit code $LASTEXITCODE."
    }

    if (-not $SkipTests) {
        Write-Host '[2/4] Running Go unit tests...'
        & go test -v -count=1 ./...
        if ($LASTEXITCODE -ne 0) {
            throw "Go unit tests failed with exit code $LASTEXITCODE."
        }
    }

    Write-Host '[3/4] Building portable win-x64 executable...'
    New-Item -ItemType Directory -Force -Path $distDir | Out-Null
    # Preserve any portable ./data directory while cleaning stale release artifacts
    Get-ChildItem -Path $distDir -File | Remove-Item -Force

    $wailsCmd = Get-Command wails -ErrorAction SilentlyContinue
    if ($null -ne $wailsCmd) {
        & wails build -clean -platform windows/amd64 -o MeNote.exe
    } else {
        $goPath = (& go env GOPATH).Trim()
        $goBinWails = Join-Path $goPath 'bin\wails.exe'
        if (Test-Path $goBinWails) {
            & $goBinWails build -clean -platform windows/amd64 -o MeNote.exe
        } else {
            & go run github.com/wailsapp/wails/v2/cmd/wails@latest build -clean -platform windows/amd64 -o MeNote.exe
        }
    }
    if ($LASTEXITCODE -ne 0) {
        throw "wails build failed with exit code $LASTEXITCODE."
    }

    if (-not (Test-Path $wailsBuiltExe)) {
        throw "Expected Wails output binary not found: $wailsBuiltExe"
    }

    Copy-Item -Path $wailsBuiltExe -Destination $exePath -Force

    Write-Host '[4/4] Generating SHA-256 checksum...'
    $hashObj = Get-FileHash -Path $exePath -Algorithm SHA256
    $hashHex = $hashObj.Hash.ToLowerInvariant()
    $shaLine = "$hashHex  MeNote.exe"
    [System.IO.File]::WriteAllText($shaPath, "$shaLine`r`n", [System.Text.Encoding]::ASCII)

    $sizeMb = [Math]::Round(((Get-Item $exePath).Length / 1MB), 2)
    Write-Host ''
    Write-Host 'Build & Publish Summary:'
    Write-Host "  Executable : $exePath ($sizeMb MB)"
    Write-Host "  SHA-256    : $hashHex"
    Write-Host "  Checksum   : $shaPath"
    Write-Host '============================================================'
} finally {
    Pop-Location
}
