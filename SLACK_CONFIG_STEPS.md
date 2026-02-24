# Slack Bot Configuration - Step by Step

Your bot token is configured, but you need to set up the Slack app to receive and send messages.

## ✅ Prerequisites Verified
- Dev server: Running on port 3000
- ngrok: Active at `https://doughty-unquickly-maurita.ngrok-free.dev`
- Bot Token: Configured (xoxb-10331356645751-...)
- App ID: A0ADJM8TRMS

---

## Step 1: Configure Event Subscriptions

1. **Go to your Slack app:**
   - Visit: https://api.slack.com/apps/A0ADJM8TRMS
   - Click on your "Meeting Scheduler" app

2. **Go to "Event Subscriptions" (left sidebar)**

3. **Enable Events:**
   - Toggle "Enable Events" to **ON**

4. **Set Request URL:**
   ```
   https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events
   ```
   - Paste this URL in the "Request URL" field
   - Wait for the green ✓ "Verified" checkmark
   - If it fails, make sure your dev server is running!

5. **Subscribe to Bot Events:**
   Scroll down to "Subscribe to bot events" and add these events:
   - `message.im` - A message was posted in a DM
   - `app_mention` - Your bot was mentioned

6. **Click "Save Changes" at the bottom**

---

## Step 2: Configure Bot Permissions

1. **Go to "OAuth & Permissions" (left sidebar)**

2. **Check Bot Token Scopes:**
   Under "Bot Token Scopes", ensure you have:
   - ✅ `chat:write` - Send messages
   - ✅ `im:history` - View DM messages
   - ✅ `im:read` - View DM info
   - ✅ `im:write` - Start DMs
   - ✅ `users:read` - View users
   - ✅ `users:read.email` - View email addresses

   If any are missing, click "Add an OAuth Scope" and add them.

3. **If you added new scopes:**
   - Scroll to top and click **"Reinstall to Workspace"**
   - Approve the permissions

---

## Step 3: Enable Messages Tab

1. **Go to "App Home" (left sidebar)**

2. **Under "Show Tabs":**
   - ✅ Enable "Messages Tab"
   - ✅ Check "Allow users to send Slash commands and messages from the messages tab"

3. No need to save - it auto-saves

---

## Step 4: Test the Bot

### Method A: Test in Slack Workspace

1. **Open Slack** (desktop or web)
   - Go to your Fusion Solution workspace

2. **Find your bot:**
   - Click "Apps" in the left sidebar
   - Find "Meeting Scheduler"
   - Click to open

3. **Send a test message:**
   ```
   Hello
   ```
   - The bot should respond (even if it says you need to connect your account)

### Method B: Test from Web Chat

1. **Open in browser:**
   ```
   http://localhost:3000
   ```

2. **First, connect Slack:**
   - Click "Connect Calendars"
   - Click "Connect Slack"
   - Authorize the app

3. **Return to home:**
   - Click "Meeting Scheduler" logo or go to http://localhost:3000

4. **Send a message:**
   ```
   Schedule a meeting with john@example.com tomorrow
   ```
   - You'll get a response saying it was sent to Slack
   - Check your Slack DM with the bot for the actual response

---

## Troubleshooting

### Bot not responding in Slack:

1. **Check Event Subscriptions:**
   - URL should show green ✓ Verified
   - Events `message.im` and `app_mention` must be added

2. **Check if services are running:**
   ```powershell
   # In PowerShell:
   curl http://localhost:3000/api/test-slack
   ```
   Should return Slack config info

3. **Check ngrok:**
   - Visit: https://doughty-unquickly-maurita.ngrok-free.dev/api/test-slack
   - Should return JSON with bot token info

4. **Restart dev server:**
   ```powershell
   # Stop all Node processes
   Get-Process | Where-Object { $_.ProcessName -eq 'node' } | Stop-Process -Force
   
   # Start fresh
   npm run dev
   ```

5. **Check Slack App logs:**
   - Go to https://api.slack.com/apps/A0ADJM8TRMS
   - Click "Event Subscriptions"
   - Scroll to bottom to see recent delivery attempts

### Bot says "couldn't find your account":

You need to connect your Slack account:
1. Go to: http://localhost:3000/connect
2. Click "Connect Slack"
3. Authorize the connection
4. Try messaging the bot again

---

## Quick Reference

**Your Configuration:**
- App ID: `A0ADJM8TRMS`
- Client ID: `10331356645751.10444365403846`
- Bot Token: `xoxb-10331356645751-...` ✅
- Webhook URL: `https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events`
- Local URL: `http://localhost:3000`

**Important URLs:**
- Slack App Dashboard: https://api.slack.com/apps/A0ADJM8TRMS
- Event Subscriptions: https://api.slack.com/apps/A0ADJM8TRMS/event-subscriptions
- OAuth & Permissions: https://api.slack.com/apps/A0ADJM8TRMS/oauth
- Your App (local): http://localhost:3000
- Test Endpoint: http://localhost:3000/api/test-slack

---

## What Happens Next

Once configured:
1. User messages the bot in Slack
2. Slack sends event to your webhook URL
3. Your app processes the message using NLP
4. App checks calendar availability
5. Bot responds with available time slots
6. User selects a time
7. Meeting gets scheduled

**Start with Step 1 above and work through each step!** ✨
