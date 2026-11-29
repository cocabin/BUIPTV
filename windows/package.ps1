# Builds dist\BUIPTV-Windows-<version>.zip: a self-contained BUIPTV.exe (no .NET install needed),
# mpv, the page, LICENSE and NOTICE. Run get-mpv.ps1 first.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
if (-not (Test-Path "$PSScriptRoot\mpv\mpv.exe")) { throw 'mpv\mpv.exe missing: run get-mpv.ps1' }
$version = (Get-Content "$root\app\appinfo.json" -Raw | ConvertFrom-Json).version
$out = "$PSScriptRoot\bin\publish"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
dotnet publish "$PSScriptRoot\LightIPTV.csproj" -c Release -r win-x64 --self-contained true -o $out `
    -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true `
    -p:DebugType=none -p:Version=$version
if ($LASTEXITCODE) { throw 'dotnet publish failed' }
Get-ChildItem $out -Filter *.xml | Remove-Item
foreach ($f in 'LICENSE', 'NOTICE') { if (Test-Path "$root\$f") { Copy-Item "$root\$f" $out } }
Copy-Item "$PSScriptRoot\mpv\VERSION.txt" "$out\mpv\" -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$root\dist" | Out-Null
$zip = "$root\dist\BUIPTV-Windows-$version.zip"
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path "$out\*" -DestinationPath $zip
"{0} ({1} MB)" -f $zip, [math]::Round((Get-Item $zip).Length / 1MB)
