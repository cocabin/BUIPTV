# Downloads mpv for Windows (shinchiro/mpv-winbuild-cmake, the build linked from mpv.io) into windows\mpv\mpv.exe.
# Pass -Tag to pin a release (default: the latest). Needs Windows 10 1803+ for tar with 7z support.
param([string]$Tag = '')
$ErrorActionPreference = 'Stop'
$api = 'https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases/' + $(if ($Tag) { "tags/$Tag" } else { 'latest' })
$rel = Invoke-RestMethod $api -Headers @{ 'User-Agent' = 'LightIPTV-build' }
$asset = $rel.assets | Where-Object { $_.name -match '^mpv-x86_64-\d{8}-git-[0-9a-f]+\.7z$' } | Select-Object -First 1
if (-not $asset) { throw "no mpv-x86_64 .7z in release $($rel.tag_name)" }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('mpv-' + [Guid]::NewGuid())
New-Item -ItemType Directory $tmp | Out-Null
try {
    $file = Join-Path $tmp $asset.name
    Write-Host "Downloading $($asset.name) ($([math]::Round($asset.size / 1MB)) MB)"
    Invoke-WebRequest $asset.browser_download_url -OutFile $file -UseBasicParsing
    & "$env:SystemRoot\System32\tar.exe" -xf $file -C $tmp mpv.exe
    if ($LASTEXITCODE) { throw 'could not unpack mpv.exe' }
    $dest = Join-Path $PSScriptRoot 'mpv'
    New-Item -ItemType Directory -Force $dest | Out-Null
    Move-Item -Force (Join-Path $tmp 'mpv.exe') $dest
    Set-Content (Join-Path $dest 'VERSION.txt') "$($asset.name)`r`n$($asset.browser_download_url)"
    Write-Host "mpv $($rel.tag_name) -> $dest\mpv.exe"
} finally { Remove-Item -Recurse -Force $tmp }
