# Quick Azure Deployment Guide

## 🚀 Quick Start - Choose Your Method

### Method 1: PowerShell Script (Easiest) ⭐
```powershell
# Run the automated deployment script
.\deploy-azure.ps1
```

### Method 2: Azure CLI
```powershell
# 1. Login
az login

# 2. Build
npm run build

# 3. Deploy
npm run azure:deploy
```

### Method 3: VS Code Extension
1. Install "Azure App Service" extension
2. Right-click project → "Deploy to Web App..."
3. Select your app

---

## ✅ Pre-Deployment Checklist

### 1. Azure Resources Created
- [ ] Resource Group: `meeting-scheduler-rg`
- [ ] App Service Plan: `meeting-scheduler-plan`
- [ ] Web App: `meeting-scheduler-app`
- [ ] SQL Server: `meeting-scheduler-sql`
- [ ] SQL Database: `MeetingSchedulerDB`

### 2. Environment Variables Set in Azure
Go to Azure Portal → App Service → Configuration → Application settings

Add all variables from `.env.local`:
```
DATABASE_URL
ENCRYPTION_KEY
JWT_SECRET
OPENAI_API_TYPE
AZURE_OPENAI_ENDPOINT
AZURE_OPENAI_API_KEY
AZURE_OPENAI_DEPLOYMENT
AZURE_OPENAI_API_VERSION
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
MICROSOFT_CLIENT_ID
MICROSOFT_CLIENT_SECRET
SLACK_CLIENT_ID
SLACK_CLIENT_SECRET
SLACK_SIGNING_SECRET
SLACK_BOT_TOKEN
SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASS
RESEND_API_KEY
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://your-app.azurewebsites.net
```

### 3. Database Configuration
- [ ] SQL Server firewall allows Azure services
- [ ] Connection string tested
- [ ] Database schema ready

---

## 📋 Quick Commands Reference

### Deploy
```powershell
# Full deployment
.\deploy-azure.ps1

# Skip build (use existing)
.\deploy-azure.ps1 -SkipBuild
```

### Database Migrations
```powershell
# SSH into Azure App Service
az webapp ssh --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Run migrations
npx prisma migrate deploy
```

### View Logs
```powershell
# Stream live logs
az webapp log tail --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Download all logs
az webapp log download --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### Restart App
```powershell
az webapp restart --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### View App Settings
```powershell
az webapp config appsettings list --name meeting-scheduler-app --resource-group meeting-scheduler-rg --output table
```

---

## 🔧 Post-Deployment Steps

### 1. Run Database Migrations
```powershell
az webapp ssh --name meeting-scheduler-app --resource-group meeting-scheduler-rg
npx prisma migrate deploy
```

### 2. Update OAuth Redirect URIs

**Google Console** (https://console.cloud.google.com)
- Authorized redirect URI: `https://your-app.azurewebsites.net/api/oauth/google/callback`

**Microsoft Azure Portal** (https://portal.azure.com)
- Redirect URI: `https://your-app.azurewebsites.net/api/oauth/microsoft/callback`

**Slack App Settings** (https://api.slack.com/apps)
- OAuth redirect URI: `https://your-app.azurewebsites.net/api/oauth/slack/callback`
- Event subscriptions URL: `https://your-app.azurewebsites.net/api/slack/events`

### 3. Test Your App
```powershell
# Open in browser
start https://your-app.azurewebsites.net

# Test API endpoint
curl https://your-app.azurewebsites.net/api/health
```

---

## 🐛 Troubleshooting

### App Not Starting
```powershell
# Check logs
az webapp log tail --name meeting-scheduler-app --resource-group meeting-scheduler-rg

# Check if environment variables are set
az webapp config appsettings list --name meeting-scheduler-app --resource-group meeting-scheduler-rg
```

### Database Connection Issues
```powershell
# Verify SQL Server firewall
az sql server firewall-rule list --resource-group meeting-scheduler-rg --server meeting-scheduler-sql

# Add your IP if needed
az sql server firewall-rule create `
  --resource-group meeting-scheduler-rg `
  --server meeting-scheduler-sql `
  --name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0
```

### Build Failures
```powershell
# Clean and rebuild locally
Remove-Item -Recurse .next
npm ci
npm run build

# Then redeploy
.\deploy-azure.ps1 -SkipBuild
```

### Slack Bot Not Responding
1. Check Event Subscriptions URL is correct
2. Verify Slack signing secret is set
3. Check logs for webhook verification
4. Test endpoint: `curl -X POST https://your-app.azurewebsites.net/api/slack/events`

---

## 📊 Monitoring

### View Metrics
```powershell
# CPU usage
az monitor metrics list `
  --resource /subscriptions/{subscription-id}/resourceGroups/meeting-scheduler-rg/providers/Microsoft.Web/sites/meeting-scheduler-app `
  --metric "CpuPercentage" `
  --start-time 2026-02-09T00:00:00Z

# Memory usage
az monitor metrics list `
  --resource /subscriptions/{subscription-id}/resourceGroups/meeting-scheduler-rg/providers/Microsoft.Web/sites/meeting-scheduler-app `
  --metric "MemoryPercentage" `
  --start-time 2026-02-09T00:00:00Z
```

### Set Up Alerts
```powershell
# High CPU alert
az monitor metrics alert create `
  --name high-cpu-alert `
  --resource-group meeting-scheduler-rg `
  --scopes /subscriptions/{subscription-id}/resourceGroups/meeting-scheduler-rg/providers/Microsoft.Web/sites/meeting-scheduler-app `
  --condition "avg CpuPercentage > 80" `
  --description "Alert when CPU exceeds 80%"
```

---

## 💰 Cost Optimization

### Scale Down for Development
```powershell
# Use Free tier (F1) for testing
az appservice plan update `
  --name meeting-scheduler-plan `
  --resource-group meeting-scheduler-rg `
  --sku F1
```

### Scale Up for Production
```powershell
# Use Premium tier (P1V2) for production
az appservice plan update `
  --name meeting-scheduler-plan `
  --resource-group meeting-scheduler-rg `
  --sku P1V2
```

---

## 🔐 Security Checklist

- [ ] All secrets in Azure App Settings (not in code)
- [ ] SQL Server firewall configured
- [ ] HTTPS enabled (automatic on Azure)
- [ ] Application Insights enabled
- [ ] IP restrictions configured (if needed)
- [ ] Managed Identity enabled (optional, for better security)

---

## 📚 Additional Resources

- [Azure App Service Docs](https://docs.microsoft.com/en-us/azure/app-service/)
- [Next.js Deployment](https://nextjs.org/docs/deployment)
- [Prisma with Azure SQL](https://www.prisma.io/docs/concepts/database-connectors/sql-server)
- [Full Deployment Guide](./AZURE_DEPLOYMENT_GUIDE.md)

---

## 🆘 Need Help?

1. Check logs: `az webapp log tail --name meeting-scheduler-app --resource-group meeting-scheduler-rg`
2. Review full guide: `AZURE_DEPLOYMENT_GUIDE.md`
3. Test locally first: `npm run dev`
4. Verify environment variables are set in Azure Portal
