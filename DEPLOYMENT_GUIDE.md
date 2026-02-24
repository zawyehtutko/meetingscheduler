# Complete Deployment Guide - AI Meeting Scheduler

## 📋 Table of Contents

1. [Prerequisites](#prerequisites)
2. [Local Development Setup](#local-development-setup)
3. [Azure Production Deployment](#azure-production-deployment)
4. [Post-Deployment Configuration](#post-deployment-configuration)
5. [Testing & Verification](#testing--verification)
6. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software & Accounts

- ✅ **Node.js 18+** - [Download](https://nodejs.org/)
- ✅ **SQL Server 2019+** - [Download](https://www.microsoft.com/en-us/sql-server/sql-server-downloads)
- ✅ **Azure Account** - [Create Free Account](https://azure.microsoft.com/free/)
- ✅ **Azure CLI** - Install: `winget install Microsoft.AzureCLI`
- ✅ **Git** - [Download](https://git-scm.com/)

### Required API Credentials

Before starting, you'll need to create accounts and get credentials from:

1. **Google Cloud Console** → [console.cloud.google.com](https://console.cloud.google.com/)
   - Create OAuth 2.0 credentials
   - Enable Google Calendar API

2. **Microsoft Azure Portal** → [portal.azure.com](https://portal.azure.com/)
   - Register an application
   - Enable Calendar.ReadWrite permission

3. **Slack API** → [api.slack.com](https://api.slack.com/apps)
   - Create a new Slack app
   - Enable Bot Token Scopes

4. **OpenAI or Azure OpenAI** → [platform.openai.com](https://platform.openai.com/)
   - Get API key for GPT-4

5. **Email Service**
   - Gmail SMTP credentials OR
   - SendGrid API key OR
   - Resend API key

---

## Local Development Setup

### Step 1: Clone and Install

```powershell
# Clone the repository
git clone <your-repo-url>
cd meeting-scheduler

# Install dependencies
npm install
```

### Step 2: Set Up SQL Server Database

**Option A: Using Docker (Recommended)**

```powershell
# Pull and run SQL Server container
docker run -e "ACCEPT_EULA=Y" -e "SA_PASSWORD=YourPassword123!" `
  -p 1433:1433 `
  --name sql-server `
  -d mcr.microsoft.com/mssql/server:2022-latest

# Wait 30-60 seconds for SQL Server to start
```

**Option B: Using Local SQL Server**

1. Download and install SQL Server Express
2. Use SQL Server Management Studio to create a new database
3. Note your connection details

### Step 3: Configure Environment Variables

Create a `.env.local` file in the project root:

```env
# ============================================
# DATABASE
# ============================================
DATABASE_URL="sqlserver://localhost:1433;database=MeetingSchedulerDB;user=sa;password=YourPassword123!;encrypt=true;trustServerCertificate=true"

# ============================================
# SECURITY
# ============================================
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_KEY="your-64-character-hex-string-here"
JWT_SECRET="your-jwt-secret-here"

# ============================================
# AI / LLM CONFIGURATION
# ============================================
# Option A: Azure OpenAI (Recommended for production)
OPENAI_API_TYPE="azure"
AZURE_OPENAI_ENDPOINT="https://your-instance.cognitiveservices.azure.com/"
AZURE_OPENAI_API_KEY="your-azure-openai-key"
AZURE_OPENAI_DEPLOYMENT="gpt-4o"
AZURE_OPENAI_API_VERSION="2024-12-01-preview"

# Option B: Standard OpenAI
# OPENAI_API_TYPE="openai"
# OPENAI_API_KEY="sk-your-openai-key"

# ============================================
# OAUTH - GOOGLE CALENDAR
# ============================================
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"

# ============================================
# OAUTH - MICROSOFT CALENDAR
# ============================================
MICROSOFT_CLIENT_ID="your-microsoft-client-id"
MICROSOFT_CLIENT_SECRET="your-microsoft-client-secret"
MICROSOFT_TENANT="common"

# ============================================
# SLACK INTEGRATION
# ============================================
SLACK_CLIENT_ID="your-slack-client-id"
SLACK_CLIENT_SECRET="your-slack-client-secret"
SLACK_SIGNING_SECRET="your-slack-signing-secret"
SLACK_BOT_TOKEN="xoxb-your-slack-bot-token"

# ============================================
# EMAIL SERVICE
# ============================================
# Option A: Gmail SMTP
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-app-password"
SMTP_FROM="your-email@gmail.com"

# Option B: Resend (Alternative)
RESEND_API_KEY="re_your_resend_key"
RESEND_FROM_EMAIL="onboarding@resend.dev"

# ============================================
# APPLICATION
# ============================================
NODE_ENV="development"
LOG_LEVEL="debug"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

**Important: Generate Secure Keys**

```powershell
# Generate ENCRYPTION_KEY (run and copy output)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate JWT_SECRET (run and copy output)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 4: Initialize Database

```powershell
# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate deploy

# (Optional) Seed demo data
npx prisma db seed
```

### Step 5: Start Development Server

```powershell
# Start the application
npm run dev
```

Visit: [http://localhost:3000](http://localhost:3000)

### Step 6: Connect Accounts (Local Testing)

1. **Open browser:** `http://localhost:3000/connect`

2. **Connect Slack:**
   - Click "Connect Slack"
   - Authorize the connection

3. **Connect Google Calendar:**
   - Click "Connect Google Calendar"
   - Allow calendar access

4. **Test the bot** by sending a message in Slack or the web interface:
   ```
   Schedule a meeting with john@example.com tomorrow at 2pm
   ```

---

## Azure Production Deployment

### Step 1: Create Azure Resources

#### Login to Azure

```powershell
az login
```

#### Set Variables

```powershell
$resourceGroup = "demo-booking-calendar"
$location = "southeastasia"
$appServicePlan = "meeting-scheduler-plan"
$webAppName = "meeting-scheduler-app"
$sqlServer = "meeting-scheduler-sql"
$sqlDatabase = "MeetingSchedulerDB"
$sqlAdmin = "admindb"
$sqlPassword = "P@ssw0rd"  # Change this!
```

#### Create Resource Group

```powershell
az group create `
  --name $resourceGroup `
  --location $location
```

#### Create SQL Server

```powershell
# Create SQL Server
az sql server create `
  --name $sqlServer `
  --resource-group $resourceGroup `
  --location $location `
  --admin-user $sqlAdmin `
  --admin-password $sqlPassword

# Create SQL Database
az sql db create `
  --name $sqlDatabase `
  --server $sqlServer `
  --resource-group $resourceGroup `
  --service-objective S0

# Configure firewall to allow Azure services
az sql server firewall-rule create `
  --resource-group $resourceGroup `
  --server $sqlServer `
  --name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0
```

#### Create App Service Plan

```powershell
# For production use B1 or higher
az appservice plan create `
  --name $appServicePlan `
  --resource-group $resourceGroup `
  --sku B1 `
  --is-linux
```

#### Create Web App

```powershell
az webapp create `
  --name $webAppName `
  --resource-group $resourceGroup `
  --plan $appServicePlan `
  --runtime "NODE:18-lts"
```

### Step 2: Configure Environment Variables in Azure

Get your SQL connection string:

```powershell
$connectionString = "sqlserver://$sqlServer.database.windows.net:1433;database=$sqlDatabase;user=$sqlAdmin;password=$sqlPassword;encrypt=true;trustServerCertificate=false"
```

Set all environment variables (replace with your actual values):

```powershell
az webapp config appsettings set `
  --name $webAppName `
  --resource-group $resourceGroup `
  --settings `
    DATABASE_URL="$connectionString" `
    ENCRYPTION_KEY="fd3ea1024794a2e81e48eb8ea7e3bec5f79c8aab6172fb5ecf44e418764f6478" `
    JWT_SECRET="a1865a1fdc381b0d5d607ad6d53d538fa24f68963d270dd6ec4be2ca015e14ae" `
    OPENAI_API_TYPE="azure" `
    AZURE_OPENAI_ENDPOINT="https://your-instance.cognitiveservices.azure.com/" `
    AZURE_OPENAI_API_KEY="your-key" `
    AZURE_OPENAI_DEPLOYMENT="gpt-4o" `
    AZURE_OPENAI_API_VERSION="2024-12-01-preview" `
    GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com" `
    GOOGLE_CLIENT_SECRET="your-secret" `
    MICROSOFT_CLIENT_ID="your-client-id" `
    MICROSOFT_CLIENT_SECRET="your-secret" `
    MICROSOFT_TENANT="common" `
    SLACK_CLIENT_ID="your-client-id" `
    SLACK_CLIENT_SECRET="your-secret" `
    SLACK_SIGNING_SECRET="your-signing-secret" `
    SLACK_BOT_TOKEN="xoxb-your-bot-token" `
    SMTP_HOST="smtp.gmail.com" `
    SMTP_PORT="587" `
    SMTP_USER="your-email@gmail.com" `
    SMTP_PASS="your-app-password" `
    SMTP_FROM="your-email@gmail.com" `
    RESEND_API_KEY="re_your_key" `
    RESEND_FROM_EMAIL="onboarding@resend.dev" `
    NODE_ENV="production" `
    LOG_LEVEL="info" `
    NEXT_PUBLIC_APP_URL="https://$webAppName.azurewebsites.net"
```

### Step 3: Configure App Settings

```powershell
# Set Node.js startup command
az webapp config set `
  --name $webAppName `
  --resource-group $resourceGroup `
  --startup-file "node_modules/.bin/next start"

# Enable Always On (prevents cold starts)
az webapp config set `
  --name $webAppName `
  --resource-group $resourceGroup `
  --always-on true
```

### Step 4: Deploy Application

**Method A: Using PowerShell Script (Easiest)**

```powershell
# Run automated deployment
.\deploy-azure.ps1

# Or skip build if already built
.\deploy-azure.ps1 -SkipBuild
```

**Method B: Manual Deployment**

```powershell
# Build the application
npm run build

# Create deployment package
$filesToDeploy = @(".next", "public", "node_modules", "package.json", "package-lock.json", "next.config.ts", "prisma")

# Create temp directory
New-Item -ItemType Directory -Path "azure-deploy-temp" -Force

# Copy files
foreach ($file in $filesToDeploy) {
    Copy-Item $file -Destination "azure-deploy-temp" -Recurse -Force
}

# Create zip
Compress-Archive -Path "azure-deploy-temp\*" -DestinationPath "deploy.zip" -Force

# Deploy
az webapp deployment source config-zip `
  --name $webAppName `
  --resource-group $resourceGroup `
  --src deploy.zip

# Cleanup
Remove-Item "azure-deploy-temp" -Recurse -Force
Remove-Item "deploy.zip" -Force
```

### Step 5: Run Database Migrations

```powershell
# SSH into Azure App Service
az webapp ssh --name $webAppName --resource-group $resourceGroup

# Inside SSH session:
cd /home/site/wwwroot
npx prisma migrate deploy
exit
```

---

## Post-Deployment Configuration

### Step 1: Update OAuth Redirect URIs

Your application URL will be: `https://your-app-name.azurewebsites.net`

#### Google Cloud Console

1. Go to: [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials)
2. Select your OAuth client
3. Add authorized redirect URI:
   ```
   https://your-app-name.azurewebsites.net/api/oauth/google/callback
   ```
4. Add authorized JavaScript origin:
   ```
   https://your-app-name.azurewebsites.net
   ```
5. Save changes

#### Microsoft Azure Portal

1. Go to: [portal.azure.com](https://portal.azure.com/) → Azure Active Directory → App registrations
2. Select your application
3. Go to Authentication → Add a platform → Web
4. Add redirect URI:
   ```
   https://your-app-name.azurewebsites.net/api/oauth/microsoft/callback
   ```
5. Save changes

#### Slack App Settings

1. Go to: [api.slack.com/apps](https://api.slack.com/apps)
2. Select your app
3. **OAuth & Permissions** → Add redirect URL:
   ```
   https://your-app-name.azurewebsites.net/api/oauth/slack/callback
   ```
4. **Event Subscriptions** → Update Request URL:
   ```
   https://your-app-name.azurewebsites.net/api/slack/events
   ```
5. Click "Verify" and ensure it shows "Verified ✓"
6. Save changes

### Step 2: Enable Application Insights (Optional but Recommended)

```powershell
# Create Application Insights
az monitor app-insights component create `
  --app meeting-scheduler-insights `
  --location $location `
  --resource-group $resourceGroup `
  --application-type web

# Get connection string
$insightsKey = az monitor app-insights component show `
  --app meeting-scheduler-insights `
  --resource-group $resourceGroup `
  --query "connectionString" -o tsv

# Add to app settings
az webapp config appsettings set `
  --name $webAppName `
  --resource-group $resourceGroup `
  --settings APPLICATIONINSIGHTS_CONNECTION_STRING="$insightsKey"
```

### Step 3: Enable Logging

```powershell
az webapp log config `
  --name $webAppName `
  --resource-group $resourceGroup `
  --application-logging filesystem `
  --detailed-error-messages true `
  --failed-request-tracing true `
  --web-server-logging filesystem
```

---

## Testing & Verification

### Step 1: Check Application Health

```powershell
# Get application URL
$appUrl = az webapp show `
  --name $webAppName `
  --resource-group $resourceGroup `
  --query "defaultHostName" -o tsv

# Test health endpoint
curl "https://$appUrl/api/health"
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2026-02-09T12:00:00.000Z"
}
```

### Step 2: View Application Logs

```powershell
# Stream live logs
az webapp log tail `
  --name $webAppName `
  --resource-group $resourceGroup
```

### Step 3: Test User Flow

1. **Open application:**
   ```
   https://your-app-name.azurewebsites.net
   ```

2. **Go to connect page:**
   ```
   https://your-app-name.azurewebsites.net/connect
   ```

3. **Connect accounts:**
   - Click "Connect Slack"
   - Click "Connect Google Calendar"
   - Click "Connect Microsoft Calendar"

4. **Test scheduling:**
   - Send message in Slack: "Schedule a meeting with john@example.com tomorrow at 2pm"
   - Bot should respond with available time slots
   - Reply with slot number (1, 2, or 3)
   - Confirm booking

### Step 4: Verify Slack Integration

1. **Check Event Subscriptions:**
   - Go to: https://api.slack.com/apps/[your-app-id]/event-subscriptions
   - URL should show: `Verified ✓`

2. **Test bot in Slack:**
   - Open Slack workspace
   - Find your bot in Apps
   - Send a test message
   - Bot should respond

---

## Troubleshooting

### Application Not Starting

**Check logs:**
```powershell
az webapp log tail --name $webAppName --resource-group $resourceGroup
```

**Common issues:**
- Missing environment variables
- Database connection failure
- Build errors

**Solution:**
```powershell
# Verify all settings are configured
az webapp config appsettings list `
  --name $webAppName `
  --resource-group $resourceGroup `
  --output table

# Restart the app
az webapp restart --name $webAppName --resource-group $resourceGroup
```

### Database Connection Errors

**Error: "Login failed for user"**

**Solution:**
```powershell
# Check SQL firewall rules
az sql server firewall-rule list `
  --resource-group $resourceGroup `
  --server $sqlServer

# Ensure Azure services are allowed
az sql server firewall-rule create `
  --resource-group $resourceGroup `
  --server $sqlServer `
  --name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0
```

### Slack Bot Not Responding

**Check Event Subscriptions:**
1. Go to Slack app settings
2. Verify Request URL shows "Verified ✓"
3. Check that these events are subscribed:
   - `message.im`
   - `app_mention`

**Test endpoint manually:**
```powershell
curl -X POST https://your-app-name.azurewebsites.net/api/slack/events `
  -H "Content-Type: application/json" `
  -d '{"type":"url_verification","challenge":"test"}'
```

### Build Failures

```powershell
# Clean build locally
Remove-Item -Recurse -Force .next
npm ci
npm run build

# Verify build succeeded, then redeploy
.\deploy-azure.ps1 -SkipBuild
```

### OAuth Redirect URI Mismatch

**Error: "redirect_uri_mismatch"**

**Solution:**
1. Verify your app URL matches in `.env` or Azure settings
2. Update redirect URIs in Google/Microsoft/Slack consoles
3. Ensure no trailing slashes in URLs

### High Memory Usage

```powershell
# Scale up to higher tier
az appservice plan update `
  --name $appServicePlan `
  --resource-group $resourceGroup `
  --sku P1V2
```

### Cold Start Issues

```powershell
# Ensure Always On is enabled
az webapp config set `
  --name $webAppName `
  --resource-group $resourceGroup `
  --always-on true
```

---

## Monitoring & Maintenance

### View Application Metrics

```powershell
# CPU usage
az monitor metrics list `
  --resource "/subscriptions/[subscription-id]/resourceGroups/$resourceGroup/providers/Microsoft.Web/sites/$webAppName" `
  --metric "CpuPercentage" `
  --start-time 2026-02-09T00:00:00Z

# Memory usage
az monitor metrics list `
  --resource "/subscriptions/[subscription-id]/resourceGroups/$resourceGroup/providers/Microsoft.Web/sites/$webAppName" `
  --metric "MemoryPercentage" `
  --start-time 2026-02-09T00:00:00Z
```

### Set Up Alerts

```powershell
# High CPU alert
az monitor metrics alert create `
  --name high-cpu-alert `
  --resource-group $resourceGroup `
  --scopes "/subscriptions/[subscription-id]/resourceGroups/$resourceGroup/providers/Microsoft.Web/sites/$webAppName" `
  --condition "avg CpuPercentage > 80" `
  --description "Alert when CPU exceeds 80%" `
  --window-size 5m
```

### Database Backup

```powershell
# Create backup
az sql db export `
  --name $sqlDatabase `
  --server $sqlServer `
  --resource-group $resourceGroup `
  --admin-user $sqlAdmin `
  --admin-password $sqlPassword `
  --storage-key-type "StorageAccessKey" `
  --storage-key "your-storage-key" `
  --storage-uri "https://yourstorage.blob.core.windows.net/backups/backup.bacpac"
```

### Scaling

**Scale Up (Vertical - More Power):**
```powershell
az appservice plan update `
  --name $appServicePlan `
  --resource-group $resourceGroup `
  --sku P1V2
```

**Scale Out (Horizontal - More Instances):**
```powershell
az appservice plan update `
  --name $appServicePlan `
  --resource-group $resourceGroup `
  --number-of-workers 3
```

---

## Quick Command Reference

### Development

```powershell
# Start dev server
npm run dev

# Build application
npm run build

# Start production server
npm start

# Run database migrations
npx prisma migrate deploy

# Open Prisma Studio
npx prisma studio
```

### Azure Deployment

```powershell
# Deploy to Azure (automated)
.\deploy-azure.ps1

# View live logs
az webapp log tail --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Restart application
az webapp restart --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# SSH into app
az webapp ssh --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### Database

```powershell
# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate deploy

# Reset database (DEV ONLY)
npx prisma migrate reset

# View database
npx prisma studio
```

---

## Security Checklist

- [ ] All secrets stored in Azure App Settings (not in code)
- [ ] SQL Server firewall configured
- [ ] HTTPS enabled (automatic on Azure)
- [ ] OAuth credentials rotated regularly
- [ ] Encryption keys are 32+ bytes
- [ ] JWT secrets are strong and unique
- [ ] Application Insights enabled
- [ ] Log Level set to "info" in production (not "debug")
- [ ] CORS configured properly
- [ ] Rate limiting enabled
- [ ] Always On enabled to prevent cold starts

---

## Cost Optimization Tips

### Development Environment

```powershell
# Use Free tier for testing
az appservice plan create `
  --name meeting-scheduler-dev-plan `
  --resource-group $resourceGroup `
  --sku F1
```

### Production Environment

```powershell
# Use B1 tier for small production
az appservice plan create `
  --name meeting-scheduler-prod-plan `
  --resource-group $resourceGroup `
  --sku B1

# Use P1V2 for high-traffic production
az appservice plan create `
  --name meeting-scheduler-prod-plan `
  --resource-group $resourceGroup `
  --sku P1V2
```

### Database Optimization

- Use S0 tier for development ($15/month)
- Use S1 tier for production ($30/month)
- Enable auto-pause for dev databases

---

## Support & Resources

### Documentation
- [Azure App Service Docs](https://docs.microsoft.com/en-us/azure/app-service/)
- [Next.js Deployment](https://nextjs.org/docs/deployment)
- [Prisma with SQL Server](https://www.prisma.io/docs/concepts/database-connectors/sql-server)
- [Slack API Documentation](https://api.slack.com/docs)

### Project Files
- `README.md` - Project overview
- `AZURE_DEPLOYMENT_GUIDE.md` - Detailed Azure setup
- `COMPLETE_SETUP_GUIDE.md` - Local usage guide
- `SLACK_BOT_USAGE.md` - Slack bot instructions

### Getting Help

1. Check this deployment guide
2. Review application logs: `az webapp log tail`
3. Test locally first: `npm run dev`
4. Verify environment variables in Azure Portal
5. Check Slack/Google/Microsoft console configurations

---

## Next Steps After Deployment

1. ✅ Test application at your Azure URL
2. ✅ Connect your calendar accounts
3. ✅ Test Slack bot integration
4. ✅ Schedule a test meeting
5. ✅ Set up monitoring and alerts
6. ✅ Configure backups
7. ✅ Document any custom configurations
8. ✅ Train team members on usage

---

**🎉 Congratulations! Your AI Meeting Scheduler is now deployed and ready to use!**

For usage instructions, see [SLACK_BOT_USAGE.md](SLACK_BOT_USAGE.md) and [COMPLETE_SETUP_GUIDE.md](COMPLETE_SETUP_GUIDE.md).
