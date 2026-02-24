# Slack Bot Usage Guide

Your Meeting Scheduler bot can automatically create Google Calendar events through Slack!

## Quick Start

1. Open Slack app
2. Go to Direct Messages → "Meeting Scheduler" bot  
3. Send a message like the examples below
4. Bot responds with 3 time options
5. Reply with "1", "2", or "3" to book
6. Calendar event is automatically created!

---

## Example Conversations

### Example 1: Simple Meeting
```
You: Schedule meeting with john@test.com tomorrow

Bot: ✅ Great! I found 3 available time slots for your meeting:

1. Thu, Feb 6 at 10:00 AM (morning time)
2. Thu, Feb 6 at 02:00 PM (your preferred time)
3. Thu, Feb 6 at 04:00 PM (afternoon time)

To book a slot, reply with the number (1, 2, or 3).

You: 2

Bot: 🎉 Meeting Booked Successfully!

📅 Meeting
🕐 Thursday, February 6, 2026 at 02:00 PM
👥 Attendees: john@test.com

✅ Added to your Google Calendar!
Calendar invites have been sent to all participants.
```

### Example 2: Specific Time
```
You: Schedule 1 hour meeting with sarah@company.com and tom@test.com next Tuesday at 3pm

Bot: ✅ Great! I found 3 available time slots for your meeting:

1. Tue, Feb 11 at 03:00 PM (your preferred time)
2. Tue, Feb 11 at 10:00 AM (morning time)
3. Tue, Feb 11 at 04:30 PM (afternoon time)

To book a slot, reply with the number (1, 2, or 3).

You: 1

Bot: 🎉 Meeting Booked Successfully!

📅 Meeting
🕐 Tuesday, February 11, 2026 at 03:00 PM
👥 Attendees: sarah@company.com, tom@test.com

✅ Added to your Google Calendar!
Calendar invites have been sent to all participants.
```

### Example 3: Flexible Date
```
You: 30 min call with team@example.com next week

Bot: ✅ Great! I found 3 available time slots for your meeting:

1. Mon, Feb 10 at 10:00 AM (morning time)
2. Tue, Feb 11 at 02:00 PM (your preferred time)
3. Wed, Feb 12 at 03:30 PM (afternoon time)

To book a slot, reply with the number (1, 2, or 3).

You: 3

Bot: 🎉 Meeting Booked Successfully!

📅 30 min call
🕐 Wednesday, February 12, 2026 at 03:30 PM
👥 Attendees: team@example.com

✅ Added to your Google Calendar!
Calendar invites have been sent to all participants.
```

---

## What the Bot Understands

### Participants (Who to meet with)
- Email addresses: `john@test.com`, `sarah@company.com`
- Multiple people: `with john@test.com and sarah@email.com`
- Just names (it will ask for emails): `meeting with John`

### Time (When to meet)
- **Relative dates**: `today`, `tomorrow`, `next week`, `next Monday`
- **Specific dates**: `February 10`, `Feb 10`, `2/10`
- **Specific times**: `at 2pm`, `at 3:30pm`, `at 14:00`
- **Flexible**: `morning`, `afternoon`, `anytime this week`

### Duration (How long)
- **Explicit**: `30 min`, `1 hour`, `90 minutes`
- **Default**: 30 minutes if not specified

### Meeting Type
- `meeting`, `call`, `sync`, `standup`, `review`, `interview`

---

## Features

✅ **Smart Availability Check**
- Bot checks your Google Calendar for conflicts
- Only suggests times when you're actually free

✅ **Automatic Google Calendar Events**
- Creates event in your calendar
- Sends invites to all attendees
- Adds Google Meet link automatically

✅ **Intelligent Slot Ranking**
- Prioritizes your requested time
- Suggests morning slots (10-11 AM)
- Offers afternoon alternatives

✅ **Complete Event Details**
- Meeting title from your message
- All participants invited
- Correct time zone
- Professional calendar invites

---

## Troubleshooting

### Bot not responding?
1. Make sure you're in the bot's Direct Message (not a channel)
2. Check Event Subscriptions are enabled in Slack API dashboard
3. Verify dev server and ngrok are both running

### "Google Calendar Not Connected" error?
1. Visit: http://localhost:3000/connect
2. Click "Connect Google Calendar"
3. Authorize the app
4. Try again in Slack

### Bot can't find any slots?
- Try a different time range: "next week" instead of "tomorrow"
- Check your Google Calendar isn't completely booked
- Try a shorter duration: "30 min" instead of "2 hours"

---

## Pro Tips

💡 **Be specific with times**: "tomorrow at 2pm" works better than just "tomorrow"

💡 **Include email addresses**: "with john@test.com" is clearer than "with John"

💡 **Try different options**: If you don't like the 3 suggested times, start a new request with a different time range

💡 **Check your calendar**: The bot reads your actual Google Calendar, so keep it updated

---

**Need help?** Message the bot with your scheduling request and it will guide you through the process!
