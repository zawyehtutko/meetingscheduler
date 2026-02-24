# Complete Setup Guide - Meeting Scheduler with Google Calendar

## 🎯 Overview

Your Meeting Scheduler bot can now:
1. ✅ Forward web chat messages to Slack
2. ✅ Process scheduling requests in Slack
3. ✅ Check your Google Calendar availability
4. ✅ Propose time slots
5. ✅ **CREATE Google Calendar events automatically!**

---

## 📋 Setup Steps

### Step 1: Connect Slack Account

1. **Open your browser:**
   ```
   http://localhost:3000/connect
   ```

2. **Click "Connect Slack"**
   - This links your web user ID to your Slack account
   - You'll be redirected to Slack to authorize
   - After authorization, you'll be returned to the connect page

### Step 2: Connect Google Calendar

1. **On the same page (/connect), click "Connect Google Calendar"**
   - You'll be redirected to Google to authorize
   - Allow calendar access
   - You'll be returned to the connect page

2. **Verify connection:**
   - You should see both Slack and Google Calendar listed as connected

---

## 🚀 How to Use

### Option A: Web Chat Interface

1. **Go to:** `http://localhost:3000`

2. **Send a scheduling request:**
   ```
   Schedule a meeting with john@example.com tomorrow at 2pm for 30 minutes
   ```

3. **The message will be forwarded to your Slack DM**

4. **Continue in Slack** (see Option B below)

### Option B: Direct Slack Messaging

1. **Open Slack** (desktop or web)

2. **Find your bot:**
   - Click "Apps" in sidebar
   - Find "Meeting Scheduler"
   - Click to open DM

3. **Send a scheduling request:**
   ```
   Schedule a meeting with john@example.com tomorrow
   ```

4. **Bot will respond with available time slots:**
   ```
   ✅ Great! I found 3 available time slots:

   1. Thu, Feb 6 at 02:00 PM (Business hours)
   2. Thu, Feb 6 at 03:00 PM (Business hours)
   3. Thu, Feb 6 at 04:00 PM (Business hours)

   To book a slot, reply with the number (1, 2, or 3).
   ```

5. **Reply with your choice:**
   ```
   1
   ```

6. **Bot confirms and creates the event:**
   ```
   🎉 Meeting Booked Successfully!

   📅 Meeting
   🕐 Thursday, February 6, 2026 at 02:00 PM
   👥 Attendees: john@example.com

   ✅ Added to your Google Calendar!
   Calendar invites have been sent to all participants.
   ```

---

## 💡 What Happens Behind the Scenes

1. **You send message** → Bot processes with NLP
2. **Bot extracts:** participant emails, time reference, duration
3. **Bot queries** your Google Calendar for availability
4. **Bot proposes** 3 best time slots (ranked by quality)
5. **You select a slot** by replying with 1, 2, or 3
6. **Bot creates:**
   - Google Calendar event
   - Sends invites to all participants
   - Adds Google Meet link automatically
   - Sets reminders
   - Saves to database

---

## 🔍 Troubleshooting

### "I couldn't find your account"

**Solution:** Connect your Slack account:
1. Visit `http://localhost:3000/connect`
2. Click "Connect Slack"
3. Authorize the connection

### "Google Calendar Not Connected"

**Solution:** Connect Google Calendar:
1. Visit `http://localhost:3000/connect`
2. Click "Connect Google Calendar"
3. Allow calendar access

### "No available time slots found"

**Possible causes:**
- Your calendar is fully booked in the requested time range
- Try a different time range ("next week" instead of "tomorrow")
- Try a shorter duration

### Bot not responding in Slack

1. **Check Event Subscriptions:**
   - Visit: https://api.slack.com/apps/A0ADJM8TRMS/event-subscriptions
   - URL should show green ✓ Verified
   - Events `message.im` and `app_mention` should be added

2. **Check services:**
   ```powershell
   .\test-slack.ps1
   ```

3. **Restart dev server:**
   ```powershell
   Get-Process | Where-Object { $_.ProcessName -eq 'node' } | Stop-Process -Force
   npm run dev
   ```

---

## 📝 Example Scheduling Requests

### Basic meeting:
```
Schedule a meeting with sarah@example.com tomorrow
```

### With specific time:
```
Book a call with john@company.com next Monday at 3pm for 45 minutes
```

### Multiple participants:
```
Schedule a meeting with sarah@example.com and mike@company.com this Friday
```

### This week:
```
Meet with team@company.com this week for 1 hour
```

---

## ✨ Features

- ✅ Natural language processing
- ✅ Multi-calendar availability check
- ✅ Smart time slot ranking
- ✅ Automatic Google Calendar event creation
- ✅ Calendar invites sent to all participants
- ✅ Google Meet links included
- ✅ Works from web chat OR Slack
- ✅ Easy slot selection (just reply with 1, 2, or 3)
- ✅ Secure OAuth token storage (encrypted)

---

## 🎉 You're All Set!

Your bot is now fully functional and can:
- Check your calendar
- Find available times
- **Create meetings automatically**

Try it out! Send a message in Slack or web chat. 🚀

---

## Support

If you encounter issues:
1. Check this guide
2. Run: `.\test-slack.ps1`
3. Check logs in the terminal running `npm run dev`
4. Review [SLACK_CONFIG_STEPS.md](SLACK_CONFIG_STEPS.md) for Slack app configuration
