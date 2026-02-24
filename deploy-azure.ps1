# Azure Deployment Script for Meeting Scheduler
# Usage: .\deploy-azure.ps1

param(
    [string]$ResourceGroup = "demo-booking-calendar",
    [string]$AppName = "meeting-scheduler-app-dev",
    [string]$Subscription = "Visual Studio Enterprise Subscription – MPN(Team_J10_150-USD)",
    [string]$Location = "southeastasia",
    [switch]$SkipBuild = $false,
    [switch]$NoPrompt = $false
)

Write-Host "🚀 Starting Azure Deployment..." -ForegroundColor Cyan

# Check if logged in to Azure
Write-Host "`n📋 Checking Azure login status..." -ForegroundColor Yellow
$account = az account show 2>$null
if (-not $account) {
    Write-Host "❌ Not logged in to Azure. Please login first." -ForegroundColor Red
    az login
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Login failed. Exiting." -ForegroundColor Red
        exit 1
    }
}

Write-Host "✅ Logged in to Azure" -ForegroundColor Green

# Set target subscription
Write-Host "`n📌 Setting Azure subscription..." -ForegroundColor Yellow
az account set --subscription "$Subscription"
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to set subscription '$Subscription'" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Subscription set: $Subscription" -ForegroundColor Green

# Build the application
if (-not $SkipBuild) {
    Write-Host "`n🔨 Building application..." -ForegroundColor Yellow
    
    # Install dependencies
    Write-Host "📦 Installing dependencies..." -ForegroundColor Cyan
    npm ci
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ npm install failed" -ForegroundColor Red
        exit 1
    }
    
    # Generate Prisma client
    Write-Host "🔧 Generating Prisma client..." -ForegroundColor Cyan
    npx prisma generate
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Prisma generate failed" -ForegroundColor Red
        exit 1
    }
    
    # Build Next.js
    Write-Host "🏗️  Building Next.js application..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Build failed" -ForegroundColor Red
        exit 1
    }
    
    Write-Host "✅ Build completed successfully" -ForegroundColor Green
} else {
    Write-Host "`n⏩ Skipping build (using existing build)" -ForegroundColor Yellow
}

# Check if web app exists
Write-Host "`n🔍 Checking if web app exists..." -ForegroundColor Yellow
$webAppExists = az webapp show --name $AppName --resource-group $ResourceGroup 2>$null
if (-not $webAppExists) {
    Write-Host "❌ Web app '$AppName' not found in resource group '$ResourceGroup'" -ForegroundColor Red
    Write-Host "Please create the web app first using the Azure Portal or CLI" -ForegroundColor Yellow
    Write-Host "`nExample:" -ForegroundColor Cyan
    Write-Host "az webapp create --name $AppName --resource-group $ResourceGroup --plan <plan-name> --runtime 'NODE:18-lts'" -ForegroundColor White
    exit 1
}

Write-Host "✅ Web app found" -ForegroundColor Green

# Create deployment package
Write-Host "`n📦 Creating deployment package..." -ForegroundColor Yellow

# Files to include in deployment
$filesToInclude = @(
    ".next",
    "public",
    "node_modules",
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "prisma"
)

# Create temporary directory
$tempDir = "azure-deploy-temp"
if (Test-Path $tempDir) {
    Remove-Item $tempDir -Recurse -Force
}
New-Item -ItemType Directory -Path $tempDir | Out-Null

# Copy files to temp directory
foreach ($file in $filesToInclude) {
    if (Test-Path $file) {
        Write-Host "  Copying $file..." -ForegroundColor Cyan
        Copy-Item $file -Destination $tempDir -Recurse -Force
    } else {
        Write-Host "  ⚠️  Warning: $file not found" -ForegroundColor Yellow
    }
}

# Create zip file
$zipFile = "deploy.zip"
if (Test-Path $zipFile) {
    Remove-Item $zipFile -Force
}

Write-Host "  Creating zip archive..." -ForegroundColor Cyan
Compress-Archive -Path "$tempDir\*" -DestinationPath $zipFile -Force

# Clean up temp directory
Remove-Item $tempDir -Recurse -Force

Write-Host "✅ Deployment package created: $zipFile" -ForegroundColor Green

# Deploy to Azure
Write-Host "`n🚀 Deploying to Azure Web App..." -ForegroundColor Yellow
Write-Host "  App Name: $AppName" -ForegroundColor Cyan
Write-Host "  Resource Group: $ResourceGroup" -ForegroundColor Cyan

az webapp deployment source config-zip `
    --name $AppName `
    --resource-group $ResourceGroup `
    --src $zipFile

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Deployment failed" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Deployment completed successfully" -ForegroundColor Green

# Clean up zip file
Remove-Item $zipFile -Force

# Get app URL
Write-Host "`n🌐 Getting application URL..." -ForegroundColor Yellow
$appUrl = az webapp show --name $AppName --resource-group $ResourceGroup --query "defaultHostName" -o tsv
$fullUrl = "https://$appUrl"

Write-Host "`n✨ Deployment Complete! ✨" -ForegroundColor Green
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "🌐 Application URL: " -NoNewline -ForegroundColor Yellow
Write-Host "$fullUrl" -ForegroundColor White
Write-Host "`n📋 Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Run database migrations: npx prisma migrate deploy" -ForegroundColor White
Write-Host "  2. Test the application" -ForegroundColor White
Write-Host "  3. Check logs: az webapp log tail --name $AppName --resource-group $ResourceGroup" -ForegroundColor White
Write-Host "  4. Update OAuth redirect URIs in Google/Microsoft/Slack consoles" -ForegroundColor White
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Ask if user wants to open the URL
if (-not $NoPrompt) {
    $openUrl = Read-Host "Would you like to open the application in your browser? (Y/n)"
    if ($openUrl -ne 'n' -and $openUrl -ne 'N') {
        Start-Process $fullUrl
    }
}
