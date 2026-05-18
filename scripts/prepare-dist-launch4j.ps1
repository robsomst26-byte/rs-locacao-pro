$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$distRoot = Join-Path (Get-Location) "dist-launch4j\RSLocacao"
$appDir = Join-Path $distRoot "app"
$dataDir = Join-Path $distRoot "data"
$fotosDir = Join-Path $distRoot "fotos_equipamentos"
$assetsDir = Join-Path $distRoot "assets"

Write-Host "Building JAR..."
.\mvnw.cmd -DskipTests package | Out-Host

$jarSource = Join-Path (Get-Location) "target\locadora-0.0.1-SNAPSHOT.jar"
if (!(Test-Path $jarSource)) {
  throw "JAR nao encontrado em: $jarSource"
}

Write-Host "Preparing dist folder..."
if (Test-Path (Split-Path -Parent $distRoot)) { Remove-Item -Recurse -Force (Split-Path -Parent $distRoot) }

New-Item -ItemType Directory -Force -Path $appDir | Out-Null
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
New-Item -ItemType Directory -Force -Path $fotosDir | Out-Null
New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null

Copy-Item -Force $jarSource (Join-Path $appDir "locadora.jar")

# Copia banco existente (se houver) para facilitar primeira execucao
$dbSource = Join-Path (Get-Location) "data\locadora.db"
if (Test-Path $dbSource) {
  Copy-Item -Force $dbSource (Join-Path $dataDir "locadora.db")
}

# Icones/arquivos do launch4j
Copy-Item -Force (Join-Path (Get-Location) "assets\app.ico") (Join-Path $assetsDir "app.ico")
Copy-Item -Force (Join-Path (Get-Location) "launch4j-locadora.xml") (Join-Path $distRoot "launch4j-locadora.xml")

Write-Host ""
Write-Host "OK. Estrutura pronta em:"
Write-Host "  $distRoot"
Write-Host ""
Write-Host "Proximos passos:"
Write-Host "  1) Baixe um JRE 21 (Temurin) e extraia para: $distRoot\\jre"
Write-Host "  2) Rode o Launch4j usando o arquivo: $distRoot\\launch4j-locadora.xml"
Write-Host "  3) O exe gerado (RSLocacaoPro.exe) deve ficar dentro de: $distRoot"

