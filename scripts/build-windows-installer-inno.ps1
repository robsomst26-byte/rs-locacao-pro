$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$appName = "RS Locacao Pro"           # Nome exibido
$packageName = "RSLocacaoPro"         # Nome sem espaços (pasta/exe do jpackage)
$version = "0.0.1"
$jar = "locadora-0.0.1-SNAPSHOT.jar"

$outJpackageDir = Join-Path (Get-Location) "dist-jpackage"
$outInnoDir = Join-Path (Get-Location) "dist-inno"
$issFile = Join-Path (Get-Location) "scripts\\installer\\RSLocacaoPro.iss"

Write-Host "Building JAR..."
.\mvnw.cmd -DskipTests package | Out-Host

$jarPath = Join-Path (Get-Location) "target\\$jar"
if (!(Test-Path $jarPath)) {
  throw "JAR nao encontrado em: $jarPath"
}

Write-Host "Building portable app-image via jpackage..."
if (Test-Path $outJpackageDir) { Remove-Item -Recurse -Force $outJpackageDir }
New-Item -ItemType Directory -Force -Path $outJpackageDir | Out-Null

jpackage `
  --type app-image `
  --name "$packageName" `
  --app-version "$version" `
  --input (Join-Path (Get-Location) "target") `
  --main-jar "$jar" `
  --icon (Join-Path (Get-Location) "assets\\app.ico") `
  --dest "$outJpackageDir"

if (!(Test-Path $issFile)) {
  throw "Arquivo .iss nao encontrado em: $issFile"
}

Write-Host "Compiling installer with Inno Setup..."

$iscc = $null
$isccCmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if ($isccCmd -ne $null) { $iscc = $isccCmd.Source }
if (!$iscc) {
  $isccCmd = Get-Command iscc -ErrorAction SilentlyContinue
  if ($isccCmd -ne $null) { $iscc = $isccCmd.Source }
}

if (!$iscc) {
  $candidates = @(
    "C:\Program Files (x86)\Inno Setup 7\ISCC.exe",
    "C:\Program Files\Inno Setup 7\ISCC.exe",
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
    "C:\Program Files\Inno Setup 6\ISCC.exe"
  )
  foreach ($c in $candidates) {
    if (Test-Path $c) { $iscc = $c; break }
  }
}

if (!$iscc) {
  Write-Host ""
  Write-Host "ERRO: Inno Setup (ISCC.exe) nao encontrado."
  Write-Host "Instale o Inno Setup e tente novamente."
  Write-Host "Dica: caminho comum: C:\\Program Files (x86)\\Inno Setup 7\\ISCC.exe"
  exit 1
}

if (Test-Path $outInnoDir) { Remove-Item -Recurse -Force $outInnoDir }
New-Item -ItemType Directory -Force -Path $outInnoDir | Out-Null

# Evita falha de antivírus/lock no executável do instalador
$oldInstaller = Join-Path $outInnoDir "RSLocacaoPro-Installer.exe"
if (Test-Path $oldInstaller) {
  try { Remove-Item -Force $oldInstaller } catch {}
}

& $iscc $issFile | Out-Host

Write-Host ""
Write-Host "OK. Instalador gerado em: $outInnoDir"
Write-Host "Arquivo esperado: RSLocacaoPro-Installer.exe"

