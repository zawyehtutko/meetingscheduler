# Slack Bot Integration Setup Guide

This guide will help you connect your Slack bot to the Meeting Scheduler app so users can schedule meetings directly from Slack DMs.

## Prerequisites
- Slack app already created (you have one: Client ID `10331356645751.10444365403846`)
- ngrok running with your domain: `unsartorially-apocrine-dania.ngrok-free.dev`
- Dev server running on port 3000

## Step 1: Get Your Bot Token

1. Go to https://api.slack.com/apps
2. Select your Meeting Scheduler app
3. Go to **OAuth & Permissions** in the left sidebar
4. Scroll to **OAuth Tokens for Your Workspace**
5. Copy the **Bot User OAuth Token** (starts with `xoxb-`)
6. Update `.env.local` with this token:
   ```env
   SLACK_BOT_TOKEN=xoxb-your-actual-token-here
   ```

## Step 2: Configure Bot Scopes

Still in **OAuth & Permissions**, scroll to **Scopes** → **Bot Token Scopes**.

Add these scopes if not already present:
- ✅ `chat:write` - Send messages as the bot
- ✅ `im:history` - View messages in direct messages
- ✅ `im:read` - View basic information about direct messages
- ✅ `im:write` - Start direct messages
- ✅ `users:read` - View users in the workspace
- ✅ `users:read.email` - View email addresses of users

> **Note:** If you add new scopes, you'll need to reinstall the app to your workspace.

## Step 3: Enable Event Subscriptions

1. In your Slack app settings, go to **Event Subscriptions**
2. Toggle **Enable Events** to **ON**
3. Set **Request URL** to:
   ```
   https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events
   ```
4. Wait for Slack to verify the URL (you should see a green ✓ "Verified")

> **Important:** Make sure your dev server is running before setting the Request URL!

## Step 4: Subscribe to Bot Events

Still in **Event Subscriptions**, scroll to **Subscribe to bot events**.

Add these events:
- ✅ `message.im` - Listen to messages in direct messages
- ✅ `app_mention` - Listen when users mention your bot

Click **Save Changes** at the bottom.

## Step 5: Enable App Home

1. Go to **App Home** in the left sidebar
2. Under **Show Tabs**, enable:
   - ✅ **Messages Tab**
   - ✅ Allow users to send Slash commands and messages from the messages tab

## Step 6: Reinstall App (if needed)

If you modified scopes or permissions:
1. Go to **Install App** in the left sidebar
2. Click **Reinstall to Workspace**
3. Authorize the app

## Step 7: Test the Integration

1. **Start your servers:**
   ```powershell
   # Terminal 1 - ngrok
   ngrok http 3000 --domain=unsartorially-apocrine-dania.ngrok-free.dev

   # Terminal 2 - Dev server
   npm run dev
   ```

2. **Open Slack** (desktop or web)

3. **Find your bot:**
   - Go to your Fusion Solution workspace
   - Click on **Apps** in the sidebar
   - Find your Meeting Scheduler app
   - Click **Open**

4. **Send a test message:**
   ```
   Schedule a meeting with john@example.com tomorrow at 2pm for 30 minutes
   ```

5. **Expected response:**
   - Bot should analyze your message
   - Check your Google Calendar availability
   - Propose 3 available time slots
   - Send a response with the slots

## How It Works

### From Slack:
1. User sends DM to bot: "Schedule meeting with john@example.com next Tuesday"
2. Slack sends event to `/api/slack/events`
3. Bot verifies signature and extracts message
4. Bot finds user by Slack ID in database
5. Bot parses message using NLP
6. Bot checks Google Calendar availability
7. Bot creates scheduling request and proposes slots
8. Bot responds back to Slack DM

### Message Format:
Users can message the bot like:
- "Schedule a meeting with [email] on [date/time] for [duration]"
- "Book 30 mins with sarah@company.com next Monday"
- "Set up a call with team@example.com tomorrow afternoon"

### Bot Responses:
- ✅ Success: Lists 3 available time slots with dates and reasons
- ❌ Missing info: Asks follow-up questions (duration, attendees, date)
- ⚠️ No slots found: Suggests trying different time range
- 🔗 Booking: Directs user to web app to confirm slot

## Troubleshooting

### "Couldn't find your account"
**Problem:** User's Slack account not linked to app account.

**Solution:** 
1. User must first connect their calendar via web app
2. The OAuth flow stores their Slack ID
3. Or manually update database:
   ```sql
   UPDATE Users 
   SET SlackUserId = 'U12345', SlackTeamId = 'T12345'
   WHERE Email = 'user@example.com';
   ```

### Event URL verification fails
**Problem:** Slack can't reach your endpoint.

**Solution:**
- Ensure dev server is running
- Check ngrok tunnel is active
- Verify URL is correct: `https://[your-domain].ngrok-free.dev/api/slack/events`
- Check no firewall blocking

### Bot doesn't respond
**Problem:** Events not reaching your server.

**Solution:**
1. Check server logs for incoming events
2. Verify bot token is correct in `.env.local`
3. Ensure `message.im` event is subscribed
4. Check user account exists in database
5. Verify signature validation isn't failing

### Bot sends duplicate messages
**Problem:** Event loop or multiple bot instances.

**Solution:**
- The code filters out `bot_id` and `bot_message` subtypes
- Check you're not running multiple dev servers
- Verify event only subscribed once

## Environment Variables Checklist

Ensure these are set in `.env.local`:
- ✅ `SLACK_CLIENT_ID` - Your app's client ID
- ✅ `SLACK_CLIENT_SECRET` - Your app's client secret
- ✅ `SLACK_SIGNING_SECRET` - For verifying requests
- ✅ `SLACK_BOT_TOKEN` - Bot OAuth token (starts with `xoxb-`)
- ✅ `NEXT_PUBLIC_APP_URL` - Your ngrok URL

## Security Notes

- ✅ Request signatures are verified using HMAC SHA256
- ✅ Timestamp validation prevents replay attacks (5-minute window)
- ✅ Bot tokens are never exposed to client
- ✅ User data is tied to Slack workspace ID

## Next Steps

Once basic DM scheduling works, you can enhance:
- **Interactive buttons** for slot selection (Slack Block Kit)
- **Slash commands** like `/schedule` for quick access
- **Channel integration** to schedule with channel members
- **Meeting reminders** sent via Slack before events
- **Status updates** when meetings are confirmed/cancelled

## Support

If you encounter issues:
1. Check server logs: Look for "Slack" in console output
2. Test Event URL: Use Slack's "Test" button in Event Subscriptions
3. Verify bot installation: Check OAuth tokens are valid
4. Database check: Ensure user records have SlackUserId populated

---

**Your Current Setup:**
- Slack Client ID: `10331356645751.10444365403846`
- Slack Team: Fusion Solution
- Connected Email: kozaw@fusionsol.com
- ngrok Domain: `unsartorially-apocrine-dania.ngrok-free.dev`
- Event URL: `https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events`
