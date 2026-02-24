# Complete ngrok Setup Guide

Your ngrok URL: **`https://doughty-unquickly-maurita.ngrok-free.dev`**

This guide will help you update all configurations to fix the "unauthorized" errors.

---

## ✅ Already Configured in .env.local

These are already set correctly:
- `NEXT_PUBLIC_APP_URL=https://doughty-unquickly-maurita.ngrok-free.dev`
- `MICROSOFT_REDIRECT_URI=https://doughty-unquickly-maurita.ngrok-free.dev/api/oauth/microsoft/callback`

---

## 🔧 Step 1: Update Google Cloud Console

### Go to Google Cloud Console:
1. Visit: **https://console.cloud.google.com/apis/credentials**
2. Select your project (or the project with your OAuth client)

### Update OAuth 2.0 Client:
1. Find your OAuth 2.0 Client ID: `809353189211-4jaet1e5of7bvkbelt2i6ourp7msn9ch.apps.googleusercontent.com`
2. Click on it to edit

### Update Authorized redirect URIs:
Add these URLs to the "Authorized redirect URIs" section:

```
https://doughty-unquickly-maurita.ngrok-free.dev/api/oauth/google/callback
http://localhost:3000/api/oauth/google/callback
```

### Update Authorized JavaScript origins:
Add these URLs to the "Authorized JavaScript origins" section:

```
https://doughty-unquickly-maurita.ngrok-free.dev
http://localhost:3000
```

4. **Click "SAVE"** at the bottom

> **Note:** Changes may take 5-10 minutes to propagate. If you get errors immediately after saving, wait a few minutes.

---

## 🤖 Step 2: Update Slack Event Subscriptions

### Go to Slack App Configuration:
1. Visit: **https://api.slack.com/apps/A0ADJM8TRMS**
2. Click on your "Meeting Scheduler" app

### Update Event Subscriptions:
1. Click **"Event Subscriptions"** in the left sidebar
2. Make sure "Enable Events" is **ON**
3. In the **"Request URL"** field, enter:
   ```
   https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events
   ```
4. Wait for the green ✓ **"Verified"** checkmark
   - If it shows an error, make sure your dev server is running (see Step 3)
   - If still failing, check the logs at `http://localhost:3000/api/slack/events`

5. **Subscribe to bot events** (if not already added):
   - `message.im` - A message was posted in a DM
   - `app_mention` - Your bot was mentioned
   - `message.channels` - A message was posted to a channel (optional)

6. Click **"Save Changes"** at the bottom

### Update Interactive Components:
1. Click **"Interactivity & Shortcuts"** in the left sidebar
2. Toggle **"Interactivity"** to **ON**
3. In the **"Request URL"** field, enter:
   ```
   https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events
   ```
4. Click **"Save Changes"**

---

## 🚀 Step 3: Restart Your Development Server

The dev server needs to be restarted to pick up any environment changes.

### In VS Code Terminal:

1. **Stop the current server** (if running):
   - Press `Ctrl+C` in the terminal where `npm run dev` is running

2. **Start the server again**:
   ```powershell
   npm run dev
   ```

3. Wait for the message:
   ```
   ✓ Ready on http://localhost:3000
   ```

---

## 🧪 Step 4: Test the Setup

### Test 1: Check if ngrok is working
Visit in your browser:
```
https://doughty-unquickly-maurita.ngrok-free.dev
```
You should see your app's homepage.

### Test 2: Test Google OAuth
1. Go to: http://localhost:3000/connect
2. Click **"Connect Google Calendar"**
3. You should be redirected to Google login
4. After authorizing, you should be redirected back successfully

**If you get "unauthorized_client" error:**
- Wait 5-10 minutes for Google's changes to propagate
- Clear your browser cache
- Try in an incognito/private window

### Test 3: Test Slack Bot
1. **Open Slack** (desktop or web)
2. Go to your **Fusion Solution** workspace
3. Click **"Apps"** in the left sidebar
4. Find and open **"Meeting Scheduler"**
5. Send a message:
   ```
   Hello
   ```
6. The bot should respond (even if asking you to connect your account)

### Test 4: Check Slack Events Verification
Visit this URL to see if Slack can reach your endpoint:
```
https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events
```
You should see: `{"error":"Method not allowed"}` (This is normal - GET requests aren't supported)

---

## 🔍 Troubleshooting

### Error: "unauthorized_client" (Google OAuth)
**Cause:** Google hasn't propagated the redirect URI changes yet.

**Solutions:**
1. Wait 5-10 minutes after saving in Google Cloud Console
2. Clear browser cache and cookies
3. Try in incognito/private window
4. Double-check the redirect URI is exactly: `https://doughty-unquickly-maurita.ngrok-free.dev/api/oauth/google/callback`

### Error: "url_verification failed" (Slack)
**Cause:** Slack can't reach your server or the endpoint isn't responding correctly.

**Solutions:**
1. Make sure dev server is running (`npm run dev`)
2. Check ngrok is active (visit the ngrok URL in browser)
3. Check server logs for errors
4. Try re-entering the URL in Slack Event Subscriptions

### Error: Bot not responding in Slack
**Causes:**
- Event Subscriptions not verified
- Bot not installed in workspace
- Missing bot scopes

**Solutions:**
1. Check Event Subscriptions shows green ✓ "Verified"
2. Go to "OAuth & Permissions" → Click "Reinstall to Workspace"
3. Verify bot token starts with `xoxb-` in .env.local
4. Check bot has these scopes:
   - `chat:write`
   - `im:history`
   - `im:read`
   - `im:write`
   - `users:read`
   - `users:read.email`

### Error: ngrok tunnel not working
**Cause:** The domain might be from the old account.

**Solutions:**
1. The domain is already registered to your account, so it should work
2. If still having issues, you can use a random domain:
   ```powershell
   ngrok http 3000
   ```
   This will give you a new random URL, then update all configs with the new URL.

---

## 📝 Quick Reference

| Service | Configuration URL |
|---------|------------------|
| Google Cloud Console | https://console.cloud.google.com/apis/credentials |
| Slack App Config | https://api.slack.com/apps/A0ADJM8TRMS |
| Your App (Local) | http://localhost:3000 |
| Your App (Public) | https://doughty-unquickly-maurita.ngrok-free.dev |
| ngrok Dashboard | http://localhost:4040 or http://localhost:4041 |

---

## ✅ Checklist

Use this to track your progress:

- [ ] Updated Google Cloud Console redirect URIs
- [ ] Saved Google Cloud Console changes
- [ ] Waited 5-10 minutes for Google changes to propagate
- [ ] Updated Slack Event Subscriptions URL
- [ ] Verified Slack Event URL (green ✓ checkmark)
- [ ] Updated Slack Interactive Components URL
- [ ] Restarted dev server (`npm run dev`)
- [ ] Tested ngrok URL in browser
- [ ] Tested Google OAuth login
- [ ] Tested Slack bot messaging
- [ ] All working! 🎉

---

## 🆘 Still Having Issues?

If you're still getting errors after following all steps:

1. **Check the terminal logs** for detailed error messages
2. **Check ngrok dashboard**: http://localhost:4040 or http://localhost:4041
3. **Verify environment variables** in `.env.local`
4. **Restart everything**:
   ```powershell
   # Stop dev server (Ctrl+C)
   # Kill ngrok
   taskkill /F /IM ngrok.exe
   
   # Start ngrok
   ngrok http 3000
   
   # Start dev server
   npm run dev
   ```
