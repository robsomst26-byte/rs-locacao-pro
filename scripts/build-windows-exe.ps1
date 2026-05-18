$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$appName = "RS Locacao Pro"
$version = "0.0.1-SNAPSHOT"
$jar = "locadora-$version.jar"

Write-Host "Building JAR..."
.\mvnw.cmd -DskipTests package | Out-Host

if (!(Test-Path ".\target\$jar")) {
  throw "JAR nao encontrado em target\$jar"
}

Write-Host "Building Windows .exe via jpackage..."
Write-Host "Obs: Para --type exe voce precisa do WiX Toolset instalado (wix311) no PATH."

if (Test-Path ".\dist") { Remove-Item -Recurse -Force ".\dist" }
New-Item -ItemType Directory -Path ".\dist" | Out-Null

jpackage `
  --type exe `
  --name "$appName" `
  --input ".\target" `
  --main-jar "$jar" `
  --dest ".\dist" `
  --app-version "0.0.1" `
  --win-console

Write-Host "OK. Saida em .\dist\"

