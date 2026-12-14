$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$toolsRoot = Join-Path $projectRoot ".tools\fluidsynth"
$soundfontRoot = Join-Path $projectRoot "assets\soundfonts"
New-Item -ItemType Directory -Force -Path $toolsRoot | Out-Null
New-Item -ItemType Directory -Force -Path $soundfontRoot | Out-Null

$fluidUrl = "https://github.com/FluidSynth/fluidsynth/releases/download/v2.6.4/fluidsynth-v2.6.4-win10-x64-cpp11.zip"
$fluidZip = Join-Path $env:TEMP "piano-studio-fluidsynth-2.6.4.zip"
$fluidSha = "c61d0a5df1228b67efed6d7265ca51075153f6d7edb5d38bbb5fc4b806282ac4"
$fluidExe = Get-ChildItem -Path $toolsRoot -Filter "fluidsynth.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1

if (-not $fluidExe) {
    Write-Host "Baixando FluidSynth 2.6.4 para Windows x64..."
    Invoke-WebRequest -Uri $fluidUrl -OutFile $fluidZip -UseBasicParsing
    $actualHash = (Get-FileHash -Path $fluidZip -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $fluidSha) {
        Remove-Item -Force $fluidZip -ErrorAction SilentlyContinue
        throw "A verificação SHA-256 do FluidSynth falhou. O arquivo foi descartado."
    }
    Expand-Archive -Path $fluidZip -DestinationPath $toolsRoot -Force
    Remove-Item -Force $fluidZip -ErrorAction SilentlyContinue
    $fluidExe = Get-ChildItem -Path $toolsRoot -Filter "fluidsynth.exe" -Recurse | Select-Object -First 1
    if (-not $fluidExe) {
        throw "O pacote do FluidSynth foi extraído, mas fluidsynth.exe não foi localizado."
    }
}

$soundfontPath = Join-Path $soundfontRoot "GeneralUser-GS.sf2"
$soundfontUrl = "https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/GeneralUser-GS.sf2"
$soundfontSha = "9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe"

$downloadSoundfont = $true
if (Test-Path $soundfontPath) {
    $existingHash = (Get-FileHash -Path $soundfontPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($existingHash -eq $soundfontSha) {
        $downloadSoundfont = $false
    }
}
if ($downloadSoundfont) {
    Write-Host "Baixando SoundFont GeneralUser GS 2.0.3..."
    Invoke-WebRequest -Uri $soundfontUrl -OutFile $soundfontPath -UseBasicParsing
    $actualHash = (Get-FileHash -Path $soundfontPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $soundfontSha) {
        Remove-Item -Force $soundfontPath -ErrorAction SilentlyContinue
        throw "A verificação SHA-256 do SoundFont falhou. O arquivo foi descartado."
    }
}

$licensePath = Join-Path $soundfontRoot "LICENSE-GeneralUser-GS.txt"
if (-not (Test-Path $licensePath)) {
    $licenseUrl = "https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/documentation/LICENSE.txt"
    Invoke-WebRequest -Uri $licenseUrl -OutFile $licensePath -UseBasicParsing
}

$versionOutput = & $fluidExe.FullName -V 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "FluidSynth foi encontrado, mas não iniciou corretamente: $versionOutput"
}

$readyFile = Join-Path $projectRoot ".tools\audio-ready.txt"
@(
    "FluidSynth 2.6.4"
    "GeneralUser GS 2.0.3"
    "Verified binaries and SoundFont by SHA-256"
) | Set-Content -Path $readyFile -Encoding UTF8

Write-Host "Piano virtual instalado e verificado."
