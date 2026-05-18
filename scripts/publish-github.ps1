# Cria repositório no GitHub e envia o código.
# Execute na raiz do projeto:  powershell -ExecutionPolicy Bypass -File scripts\publish-github.ps1

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root

$ghCmd = Get-Command gh -ErrorAction SilentlyContinue
$ghPath = if ($ghCmd) { $ghCmd.Source } else { $null }
if (-not $ghPath) {
    $portable = "$env:TEMP\gh-cli\bin\gh.exe"
    if (-not (Test-Path $portable)) {
        Write-Host "Baixando GitHub CLI..."
        $ghDir = "$env:TEMP\gh-cli"
        New-Item -ItemType Directory -Force -Path $ghDir | Out-Null
        $zip = "$ghDir\gh.zip"
        Invoke-WebRequest -Uri "https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip" -OutFile $zip -UseBasicParsing
        Expand-Archive -Path $zip -DestinationPath $ghDir -Force
        $portable = (Get-ChildItem $ghDir -Recurse -Filter gh.exe | Select-Object -First 1).FullName
    }
    $ghPath = $portable
}

& $ghPath auth status 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Login no GitHub (siga as instruções no navegador):" -ForegroundColor Yellow
    & $ghPath auth login -h github.com -p https -w
}

& "C:\Program Files\Git\bin\git.exe" branch -M main 2>$null

$repoName = if ($env:GITHUB_REPO_NAME) { $env:GITHUB_REPO_NAME } else { "rs-locacao-pro" }
$visibility = if ($env:GITHUB_REPO_PRIVATE -eq "1") { "--private" } else { "--public" }

Write-Host "Criando repositório $repoName..." -ForegroundColor Cyan
& $ghPath repo create $repoName $visibility --source . --remote origin --push

if ($LASTEXITCODE -eq 0) {
    $url = & $ghPath repo view --json url -q .url
    Write-Host "Repositório: $url" -ForegroundColor Green
} else {
    Write-Host "Se o repositório já existir, configure o remote manualmente:" -ForegroundColor Yellow
    Write-Host "  git remote add origin https://github.com/SEU_USUARIO/$repoName.git"
    Write-Host "  git push -u origin main"
}
