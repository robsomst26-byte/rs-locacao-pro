$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$appName = "RS Locacao Pro"
$version = "0.0.1"
$jar = "locadora-0.0.1-SNAPSHOT.jar"

$destRoot = "C:\RSLocacao"
$outDir = Join-Path (Get-Location) "dist-jpackage"

Write-Host "Building JAR..."
.\mvnw.cmd -DskipTests package | Out-Host

$jarPath = Join-Path (Get-Location) "target\$jar"
if (!(Test-Path $jarPath)) {
  throw "JAR nao encontrado em: $jarPath"
}

if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

Write-Host "Building portable app-image via jpackage..."
jpackage `
  --type app-image `
  --name "$appName" `
  --app-version "$version" `
  --input (Join-Path (Get-Location) "target") `
  --main-jar "$jar" `
  --icon (Join-Path (Get-Location) "assets\app.ico") `
  --dest "$outDir"

$imageDir = Join-Path $outDir $appName
if (!(Test-Path $imageDir)) {
  throw "App-image nao encontrado em: $imageDir"
}

Write-Host "Installing to $destRoot ..."
if (Test-Path $destRoot) {
  # Se estiver em uso, o usuario precisa fechar o app antes.
  Remove-Item -Recurse -Force $destRoot
}
New-Item -ItemType Directory -Force -Path $destRoot | Out-Null

# Copia o app-image
Copy-Item -Recurse -Force "$imageDir\*" "$destRoot\"

# Pastas de dados do sistema (ficam ao lado do .exe)
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "data") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "fotos_equipamentos") | Out-Null

# Copia DB existente (opcional)
$dbSource = Join-Path (Get-Location) "data\locadora.db"
if (Test-Path $dbSource) {
  Copy-Item -Force $dbSource (Join-Path $destRoot "data\locadora.db")
}

Write-Host ""
Write-Host "OK. Portavel pronto em: $destRoot"
Write-Host "Execute pelo atalho em: $destRoot\$appName\$appName.exe (ou dentro da pasta do app)."
Write-Host "Para entregar ao cliente: compacte a pasta $destRoot em .zip."

