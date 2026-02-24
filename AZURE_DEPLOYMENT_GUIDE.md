# Azure Deployment Guide

## Prerequisites

- Azure account with active subscription
- Azure CLI installed: `winget install Microsoft.AzureCLI`
- Node.js 18+ installed
- Git repository for your project

## Deployment Options

### Option 1: Deploy via Azure CLI (Recommended)

#### 1. Login to Azure
```powershell
az login
```

#### 2. Create Resource Group (if not exists)
```powershell
az group create --name meeting-scheduler-rg --location southeastasia
```

#### 3. Create App Service Plan
```powershell
az appservice plan create `
  --name meeting-scheduler-plan `
  --resource-group meeting-scheduler-rg `
  --sku B1 `
  --is-linux
```

#### 4. Create Web App
```powershell
az webapp create `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --plan meeting-scheduler-plan `
  --runtime "NODE:18-lts"
```

#### 5. Configure Environment Variables
```powershell
# Set all environment variables from .env.local
az webapp config appsettings set `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --settings `
    DATABASE_URL="__REPLACE_WITH_DATABASE_URL__" `
    ENCRYPTION_KEY="__REPLACE_WITH_ENCRYPTION_KEY__" `
    JWT_SECRET="__REPLACE_WITH_JWT_SECRET__" `
    OPENAI_API_TYPE="azure" `
    AZURE_OPENAI_ENDPOINT="__REPLACE_WITH_AZURE_OPENAI_ENDPOINT__" `
    AZURE_OPENAI_API_KEY="__REPLACE_WITH_AZURE_OPENAI_API_KEY__" `
    AZURE_OPENAI_DEPLOYMENT="gpt-4o" `
    AZURE_OPENAI_API_VERSION="2024-12-01-preview" `
    GOOGLE_CLIENT_ID="__REPLACE_WITH_GOOGLE_CLIENT_ID__" `
    GOOGLE_CLIENT_SECRET="__REPLACE_WITH_GOOGLE_CLIENT_SECRET__" `
    MICROSOFT_CLIENT_ID="__REPLACE_WITH_MICROSOFT_CLIENT_ID__" `
    MICROSOFT_CLIENT_SECRET="__REPLACE_WITH_MICROSOFT_CLIENT_SECRET__" `
    MICROSOFT_TENANT="common" `
    SLACK_CLIENT_ID="__REPLACE_WITH_SLACK_CLIENT_ID__" `
    SLACK_CLIENT_SECRET="__REPLACE_WITH_SLACK_CLIENT_SECRET__" `
    SLACK_SIGNING_SECRET="__REPLACE_WITH_SLACK_SIGNING_SECRET__" `
    SLACK_BOT_TOKEN="__REPLACE_WITH_SLACK_BOT_TOKEN__" `
    SMTP_HOST="smtp.gmail.com" `
    SMTP_PORT="587" `
    SMTP_USER="__REPLACE_WITH_SMTP_USER__" `
    SMTP_PASS="__REPLACE_WITH_SMTP_PASS__" `
    SMTP_FROM="__REPLACE_WITH_SMTP_FROM__" `
    RESEND_API_KEY="__REPLACE_WITH_RESEND_API_KEY__" `
    RESEND_FROM_EMAIL="onboarding@resend.dev" `
    NODE_ENV="production" `
    LOG_LEVEL="info" `
    NEXT_PUBLIC_APP_URL="https://meeting-scheduler-app.azurewebsites.net"
```

#### 6. Configure Startup Command
```powershell
az webapp config set `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --startup-file "node_modules/.bin/next start"
```

#### 7. Deploy Code
```powershell
# Build locally first
npm run build

# Deploy via zip
az webapp deployment source config-zip `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --src deploy.zip
```

### Option 2: Deploy via VS Code Extension

#### 1. Install Azure App Service Extension
- Open VS Code
- Go to Extensions (Ctrl+Shift+X)
- Search for "Azure App Service"
- Install the extension

#### 2. Sign in to Azure
- Click Azure icon in sidebar
- Click "Sign in to Azure"
- Follow authentication flow

#### 3. Deploy
- Right-click your project folder
- Select "Deploy to Web App..."
- Choose your subscription
- Select existing web app or create new
- Confirm deployment

### Option 3: Deploy via GitHub Actions (CI/CD)

#### 1. Get Publish Profile
```powershell
az webapp deployment list-publishing-profiles `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --xml > publish-profile.xml
```

#### 2. Add Secret to GitHub
- Go to GitHub repository → Settings → Secrets → Actions
- Add new secret: `AZURE_WEBAPP_PUBLISH_PROFILE`
- Paste contents of publish-profile.xml

#### 3. Create GitHub Actions Workflow

Create `.github/workflows/azure-deploy.yml`:

```yaml
name: Deploy to Azure App Service

on:
  push:
    branches:
      - main
  workflow_dispatch:

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Generate Prisma Client
      run: npx prisma generate
    
    - name: Build Next.js app
      run: npm run build
      env:
        DATABASE_URL: ${{ secrets.DATABASE_URL }}
        NEXT_PUBLIC_APP_URL: https://meeting-scheduler-app.azurewebsites.net
    
    - name: Deploy to Azure Web App
      uses: azure/webapps-deploy@v2
      with:
        app-name: 'meeting-scheduler-app'
        publish-profile: ${{ secrets.AZURE_WEBAPP_PUBLISH_PROFILE }}
        package: .
```

## Post-Deployment Configuration

### 1. Configure Always On (Recommended)
```powershell
az webapp config set `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --always-on true
```

### 2. Enable Application Insights
```powershell
az monitor app-insights component create `
  --app meeting-scheduler-insights `
  --location southeastasia `
  --resource-group meeting-scheduler-rg `
  --application-type web

az webapp config appsettings set `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --settings APPLICATIONINSIGHTS_CONNECTION_STRING="<connection-string>"
```

### 3. Configure Custom Domain (Optional)
```powershell
# Add custom domain
az webapp config hostname add `
  --webapp-name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --hostname yourdomain.com

# Enable HTTPS
az webapp config ssl bind `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --certificate-thumbprint <thumbprint> `
  --ssl-type SNI
```

### 4. Scale Up/Out
```powershell
# Scale up (vertical)
az appservice plan update `
  --name meeting-scheduler-plan `
  --resource-group meeting-scheduler-rg `
  --sku P1V2

# Scale out (horizontal)
az appservice plan update `
  --name meeting-scheduler-plan `
  --resource-group meeting-scheduler-rg `
  --number-of-workers 2
```

### 5. Configure Database Firewall
```powershell
# Allow Azure services
az sql server firewall-rule create `
  --resource-group meeting-scheduler-rg `
  --server meeting-scheduler-sql `
  --name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0

# Allow specific IP
az sql server firewall-rule create `
  --resource-group meeting-scheduler-rg `
  --server meeting-scheduler-sql `
  --name AllowMyIP `
  --start-ip-address <your-ip> `
  --end-ip-address <your-ip>
```

### 6. Run Prisma Migrations
```powershell
# SSH into app service
az webapp ssh --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Inside SSH session
cd /home/site/wwwroot
npx prisma migrate deploy
```

## Troubleshooting

### View Logs
```powershell
# Stream logs
az webapp log tail --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Download logs
az webapp log download --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### Enable Detailed Logging
```powershell
az webapp log config `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --application-logging filesystem `
  --detailed-error-messages true `
  --failed-request-tracing true `
  --web-server-logging filesystem
```

### Restart App
```powershell
az webapp restart --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### Check App Settings
```powershell
az webapp config appsettings list `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg
```

## Update OAuth Redirect URIs

After deployment, update redirect URIs in:

### Google Cloud Console
1. Go to https://console.cloud.google.com/apis/credentials
2. Update redirect URI to: `https://meeting-scheduler-app.azurewebsites.net/api/oauth/google/callback`

### Microsoft Azure Portal
1. Go to https://portal.azure.com/#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/RegisteredApps
2. Update redirect URI to: `https://meeting-scheduler-app.azurewebsites.net/api/oauth/microsoft/callback`

### Slack App Settings
1. Go to https://api.slack.com/apps
2. Update redirect URI to: `https://meeting-scheduler-app.azurewebsites.net/api/oauth/slack/callback`
3. Update Event Subscriptions Request URL to: `https://meeting-scheduler-app.azurewebsites.net/api/slack/events`

## Cost Optimization

### Use Development Tier for Testing
```powershell
az appservice plan create `
  --name meeting-scheduler-dev-plan `
  --resource-group meeting-scheduler-rg `
  --sku F1 `
  --is-linux
```

### Use Deployment Slots
```powershell
az webapp deployment slot create `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --slot staging

# Deploy to staging
az webapp deployment source config-zip `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --slot staging `
  --src deploy.zip

# Swap to production
az webapp deployment slot swap `
  --name meeting-scheduler-app `
  --resource-group meeting-scheduler-rg `
  --slot staging
```

## Monitoring

### Set Up Alerts
```powershell
az monitor metrics alert create `
  --name high-cpu-alert `
  --resource-group meeting-scheduler-rg `
  --scopes /subscriptions/{subscription-id}/resourceGroups/meeting-scheduler-rg/providers/Microsoft.Web/sites/meeting-scheduler-app `
  --condition "avg Percentage CPU > 80" `
  --description "Alert when CPU exceeds 80%"
```

### View Metrics
```powershell
az monitor metrics list `
  --resource /subscriptions/{subscription-id}/resourceGroups/meeting-scheduler-rg/providers/Microsoft.Web/sites/meeting-scheduler-app `
  --metric "CpuPercentage"
```

## Next Steps

1. Test deployment: Visit your app URL
2. Check logs for errors
3. Run database migrations
4. Update OAuth redirect URIs
5. Test Slack bot integration
6. Configure monitoring and alerts
7. Set up backup strategy
8. Document runbook for team

## Additional Resources

- [Azure App Service Documentation](https://docs.microsoft.com/en-us/azure/app-service/)
- [Next.js on Azure](https://docs.microsoft.com/en-us/azure/app-service/quickstart-nodejs)
- [Prisma with Azure SQL](https://www.prisma.io/docs/concepts/database-connectors/sql-server)
