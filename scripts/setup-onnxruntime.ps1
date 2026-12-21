param(
    [string]$Version = "1.28.0",
    [string]$Destination = "$PSScriptRoot\..\src-tauri\onnxruntime.dll"
)

$ErrorActionPreference = "Stop"

$url = "https://github.com/microsoft/onnxruntime/releases/download/v$Version/onnxruntime-win-x64-$Version.zip"
$tempZip = Join-Path $env:TEMP "onnxruntime-$Version.zip"
$tempDir = Join-Path $env:TEMP "onnxruntime-$Version-extracted"

Write-Host "Downloading ONNX Runtime v$Version from $url..."
Invoke-WebRequest -Uri $url -OutFile $tempZip

if (Test-Path $tempDir) {
    Remove-Item -Recurse -Force $tempDir
}
Expand-Archive -Path $tempZip -DestinationPath $tempDir

$dllSource = Join-Path $tempDir "onnxruntime-win-x64-$Version\lib\onnxruntime.dll"
if (-not (Test-Path $dllSource)) {
    throw "onnxruntime.dll was not found inside downloaded archive at $dllSource"
}

$destParent = Split-Path -Parent $Destination
if (-not (Test-Path $destParent)) {
    New-Item -ItemType Directory -Force -Path $destParent | Out-Null
}

Copy-Item -Path $dllSource -Destination $Destination -Force
Remove-Item -Recurse -Force $tempZip, $tempDir

Write-Host "Installed onnxruntime.dll v$Version to $Destination"
