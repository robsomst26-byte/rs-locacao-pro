$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$appName = "RS Locacao Pro"
$version = "0.0.1"
$jar = "locadora-0.0.1-SNAPSHOT.jar"

$outDir = Join-Path (Get-Location) "dist-installer"
$icon = Join-Path (Get-Location) "assets\\app.ico"

Write-Host "Building JAR..."
.\mvnw.cmd -DskipTests package | Out-Host

$jarPath = Join-Path (Get-Location) "target\\$jar"
if (!(Test-Path $jarPath)) {
  throw "JAR nao encontrado em: $jarPath"
}
if (!(Test-Path $icon)) {
  throw "Icon nao encontrado em: $icon (rode .\\scripts\\generate-icon.ps1)"
}

if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Upgrade UUID fixa: permite upgrade por cima sem duplicar instalação.
# Gere uma vez e mantenha para as próximas versões.
$upgradeUuid = "9b5e0b8b-4dbe-4f6e-8b52-9f1b7c5c7f44"

Write-Host "Building Windows installer (.exe) via jpackage..."
Write-Host "Obs: jpackage --type exe no Windows precisa do WiX Toolset (candle/light) instalado no PATH."

jpackage `
  --type exe `
  --name "$appName" `
  --app-version "$version" `
  --vendor "RS Locacao" `
  --input (Join-Path (Get-Location) "target") `
  --main-jar "$jar" `
  --icon "$icon" `
  --dest "$outDir" `
  --win-shortcut `
  --win-menu `
  --win-menu-group "RS Locacao" `
  --win-dir-chooser `
  --win-upgrade-uuid "$upgradeUuid"

Write-Host ""
Write-Host "OK. Instalador gerado em: $outDir"
Write-Host "Dica: envie esse .exe para o cliente baixar e instalar."

