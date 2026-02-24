# Deployment Checklist - Azure Production

## ✅ Configuration Files Updated

### 1. `.env.local` ✓
- ✅ `NEXT_PUBLIC_APP_URL` → `http://meeting-scheduler-app-dev.azurewebsites.net/`
- ✅ `MICROSOFT_REDIRECT_URI` → `http://meeting-scheduler-app-dev.azurewebsites.net//api/oauth/microsoft/callback`
- ✅ Production Slack credentials active
- ✅ Azure SQL connection string configured

### 2. `next.config.ts` ✓
- ✅ `allowedDevOrigins` updated to Azure URL

---

## 🔧 OAuth Provider Configuration Required

### Google Cloud Console
**Action Required:** Update OAuth 2.0 redirect URIs

1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Select your OAuth 2.0 Client ID: `809353189211-4jaet1e5of7bvkbelt2i6ourp7msn9ch.apps.googleusercontent.com`
3. Under **Authorized redirect URIs**, add:
   ```
   http://meeting-scheduler-app-dev.azurewebsites.net//api/oauth/google/callback
   ```
4. Under **Authorized JavaScript origins**, add:
   ```
   http://meeting-scheduler-app-dev.azurewebsites.net/
   ```
5. Click **Save**

### Microsoft Azure Portal
**Action Required:** Update redirect URI

1. Go to [Azure Portal - App Registrations](https://portal.azure.com/#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/RegisteredApps)
2. Select your app: `37ae89e3-e359-4f05-9f59-0665bc8b4f00`
3. Go to **Authentication** → **Platform configurations** → **Web**
4. Update redirect URI to:
   ```
   http://meeting-scheduler-app-dev.azurewebsites.net//api/oauth/microsoft/callback
   ```
5. Click **Save**

### Slack App Configuration
**Action Required:** Update Request URL and Redirect URLs

1. Go to [Slack API Apps](https://api.slack.com/apps)
2. Select your production app: `10331356645751.10482832138241`
3. Update **Event Subscriptions**:
   - Request URL:
     ```
     http://meeting-scheduler-app-dev.azurewebsites.net//api/slack/events
     ```
   - Wait for verification ✅
4. Update **OAuth & Permissions**:
   - Redirect URLs:
     ```
     http://meeting-scheduler-app-dev.azurewebsites.net//api/oauth/slack/callback
     ```
5. Update **Interactivity & Shortcuts**:
   - Request URL:
     ```
     http://meeting-scheduler-app-dev.azurewebsites.net//api/slack/events
     ```
6. Click **Save Changes**

---

## 🚀 Deployment Steps

### Deploy to Azure App Service

Run the deployment script:
```powershell
.\deploy-azure.ps1
```

Or manually:
```powershell
# 1. Build the application
npm run build

# 2. Deploy to Azure
az webapp deploy --resource-group meeting-scheduler-rg --name meeting-scheduler-app --src-path .next --type static

# Alternative: Using ZIP deployment
Compress-Archive -Path .next\* -DestinationPath deploy.zip
az webapp deployment source config-zip --resource-group meeting-scheduler-rg --name meeting-scheduler-app --src deploy.zip
```

---

## 🧪 Post-Deployment Verification

### 1. Health Check
```powershell
Invoke-WebRequest -Uri "http://meeting-scheduler-app-dev.azurewebsites.net//api/health" -UseBasicParsing
```
Expected: `{"status":"ok"}`

### 2. Test Google OAuth
1. Visit: http://meeting-scheduler-app-dev.azurewebsites.net//connect
2. Click "Connect Google Calendar"
3. Complete OAuth flow
4. Verify connection appears

### 3. Test Microsoft OAuth
1. Visit: http://meeting-scheduler-app-dev.azurewebsites.net//connect
2. Click "Connect Outlook Calendar"
3. Complete OAuth flow
4. Verify connection appears

### 4. Test Slack Bot
1. In Slack workspace, send DM to bot: `@MeetingScheduler hello`
2. Bot should respond
3. Try scheduling: `@MeetingScheduler schedule a meeting with john@example.com tomorrow at 2pm`

### 5. Database Connectivity
```powershell
# Test from deployed app
$response = Invoke-RestMethod -Uri "http://meeting-scheduler-app-dev.azurewebsites.net//api/accounts" -UseBasicParsing
Write-Host "Connected calendars: $($response.accounts.length)"
```

---

## 🔐 Security Checklist

- [ ] All secrets encrypted in database
- [ ] OAuth tokens using production credentials
- [ ] HTTPS enforced (Azure handles this)
- [ ] Database connection encrypted (`encrypt=true`)
- [ ] No development/debug logs in production
- [ ] Environment variable `NODE_ENV` set correctly

---

## 📊 Monitoring

### Azure App Service Logs
```powershell
# Stream logs
az webapp log tail --resource-group meeting-scheduler-rg --name meeting-scheduler-app

# Download logs
az webapp log download --resource-group meeting-scheduler-rg --name meeting-scheduler-app --log-file logs.zip
```

### Application Insights (if configured)
- Monitor API response times
- Track error rates
- View user analytics

---

## 🔄 Rollback Plan

If deployment fails:
```powershell
# Revert to previous deployment slot
az webapp deployment slot swap --resource-group meeting-scheduler-rg --name meeting-scheduler-app --slot staging --target-slot production

# Or redeploy previous version
git checkout <previous-commit>
npm run build
.\deploy-azure.ps1
```

---

## 📝 Notes

- **Current Environment:** Production (Azure)
- **Deployment URL:** `http://meeting-scheduler-app-dev.azurewebsites.net/`
- **Database:** Azure SQL - `meeting-scheduler-sql.database.windows.net`
- **AI Service:** Azure OpenAI - `chuti-mewh68e5-eastus2.cognitiveservices.azure.com`
- **Local Development:** Switch back to ngrok URLs in `.env.local` when developing locally

---

## ⚠️ Important Reminders

1. **Before deployment**, ensure all OAuth providers have the correct redirect URIs
2. **After deployment**, test all OAuth flows immediately
3. **Slack Event URL** must be verified before the bot will work
4. **Monitor logs** for the first 30 minutes after deployment
5. **Keep `.env.local` secure** - never commit to version control

---

## 🎯 Current Status

- [x] Configuration files updated
- [ ] OAuth providers updated (requires manual action)
- [ ] Deploy to Azure
- [ ] Post-deployment verification
- [ ] Monitoring enabled

**Next Step:** Update OAuth provider configurations in Google Cloud Console, Azure Portal, and Slack App settings.
