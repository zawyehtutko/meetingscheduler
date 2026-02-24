# Bot Integration Guide

## Overview

The AI Meeting Scheduler includes full integration with both Slack and Microsoft Teams, providing a conversational interface for scheduling meetings directly from your team chat.

## Architecture

### Unified Message Router
All bot messages flow through a unified message router (`src/lib/messaging/message-router.ts`) that:
- Normalizes messages from different platforms
- Routes to the AI scheduling agent
- Manages conversation state
- Formats responses for each platform
- Handles user creation and management

### Platform-Specific Components

**Slack:**
- `src/lib/messaging/slack/slack-bot.ts` - Bot initialization and API methods
- `src/lib/messaging/slack/handlers.ts` - Event handlers (mentions, DMs, buttons)
- `src/lib/messaging/slack/blocks.ts` - Block Kit UI builders
- `src/app/api/slack/events/route.ts` - Events webhook
- `src/app/api/slack/interactive/route.ts` - Interactive components webhook

**Teams:**
- `src/lib/messaging/teams/teams-bot.ts` - Bot Framework handler
- `src/lib/messaging/teams/cards.ts` - Adaptive Card builders
- `src/app/api/teams/messages/route.ts` - Messages webhook

## Slack Setup

### 1. Create Slack App

1. Go to https://api.slack.com/apps
2. Click "Create New App" → "From scratch"
3. Name: "AI Meeting Scheduler"
4. Select your workspace

### 2. Configure Bot Settings

**OAuth & Permissions** → **Scopes**:
- `app_mentions:read` - Listen to mentions
- `channels:history` - Read channel messages
- `chat:write` - Send messages
- `im:history` - Read DM history
- `im:write` - Send DMs
- `reactions:write` - Add reactions
- `users:read` - Get user info
- `users:read.email` - Get user emails
- `commands` - Use slash commands

### 3. Enable Events

**Event Subscriptions**:
- Enable Events: ON
- Request URL: `https://your-domain.com/api/slack/events`
- Subscribe to bot events:
  - `app_mention` - Bot is mentioned
  - `message.im` - Direct message received

### 4. Enable Interactivity

**Interactivity & Shortcuts**:
- Interactivity: ON
- Request URL: `https://your-domain.com/api/slack/interactive`

### 5. Add Slash Command

**Slash Commands** → Create `/schedule`:
- Command: `/schedule`
- Request URL: `https://your-domain.com/api/slack/events`
- Short Description: "Schedule a meeting with AI"
- Usage Hint: "meeting with alice@example.com tomorrow"

### 6. Install to Workspace

1. **Install App** → Install to your workspace
2. Copy **Bot User OAuth Token** → Add to `.env` as `SLACK_BOT_TOKEN`
3. Copy **Signing Secret** → Add to `.env` as `SLACK_SIGNING_SECRET`

### 7. Environment Variables

```env
SLACK_CLIENT_ID=your_client_id
SLACK_CLIENT_SECRET=your_client_secret
SLACK_SIGNING_SECRET=your_signing_secret
SLACK_BOT_TOKEN=xoxb-your-bot-token
SLACK_APP_TOKEN=xapp-your-app-token  # Optional: for Socket Mode
```

## Teams Setup

### 1. Register Azure AD App

1. Go to https://portal.azure.com
2. **Azure Active Directory** → **App registrations** → **New registration**
3. Name: "AI Meeting Scheduler Bot"
4. Supported account types: "Accounts in any organizational directory"
5. Register

### 2. Create Client Secret

1. **Certificates & secrets** → **New client secret**
2. Description: "Bot secret"
3. Copy the secret value → Add to `.env` as `TEAMS_APP_PASSWORD`
4. Copy Application (client) ID → Add to `.env` as `TEAMS_APP_ID`

### 3. Register Bot in Bot Framework

1. Go to https://dev.botframework.com/bots/new
2. **Bot handle**: ai-meeting-scheduler (must be unique)
3. **Microsoft App ID**: Use the app ID from Azure AD
4. **Messaging endpoint**: `https://your-domain.com/api/teams/messages`
5. Create

### 4. Connect to Teams Channel

1. In Bot Framework portal → **Channels**
2. Click **Microsoft Teams** icon
3. Enable the channel
4. Agree to terms

### 5. Create Teams App Manifest

Create `manifest.json`:

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/teams/v1.16/MicrosoftTeams.schema.json",
  "manifestVersion": "1.16",
  "version": "1.0.0",
  "id": "YOUR_APP_ID",
  "packageName": "com.yourcompany.aimeetingscheduler",
  "developer": {
    "name": "Your Company",
    "websiteUrl": "https://your-domain.com",
    "privacyUrl": "https://your-domain.com/privacy",
    "termsOfUseUrl": "https://your-domain.com/terms"
  },
  "name": {
    "short": "AI Scheduler",
    "full": "AI Meeting Scheduler"
  },
  "description": {
    "short": "Schedule meetings with AI",
    "full": "AI-powered meeting scheduler that finds optimal times across calendars"
  },
  "icons": {
    "outline": "outline.png",
    "color": "color.png"
  },
  "accentColor": "#4A5EFF",
  "bots": [
    {
      "botId": "YOUR_APP_ID",
      "scopes": ["personal", "team", "groupchat"],
      "supportsFiles": false,
      "isNotificationOnly": false,
      "commandLists": [
        {
          "scopes": ["personal", "team", "groupchat"],
          "commands": [
            {
              "title": "help",
              "description": "Show help message"
            },
            {
              "title": "status",
              "description": "Show upcoming meetings"
            }
          ]
        }
      ]
    }
  ],
  "permissions": ["identity", "messageTeamMembers"],
  "validDomains": ["your-domain.com"]
}
```

### 6. Upload to Teams

1. Zip `manifest.json` with icon files
2. In Teams → **Apps** → **Manage your apps** → **Upload an app**
3. Select the zip file

### 7. Environment Variables

```env
TEAMS_APP_ID=your_app_id
TEAMS_APP_PASSWORD=your_app_password
MICROSOFT_CLIENT_ID=your_client_id
MICROSOFT_CLIENT_SECRET=your_client_secret
MICROSOFT_TENANT_ID=common  # or your tenant ID
```

## Usage Examples

### Slack

**Mention the bot:**
```
@AI Scheduler schedule a meeting with alice@example.com tomorrow at 2pm
```

**Direct message:**
```
Book a call with john@company.com next week for 30 minutes
```

**Slash command:**
```
/schedule team sync with engineering on Monday
```

**Interactive selection:**
The bot will present time slots with buttons/dropdowns for selection.

### Teams

**Personal chat:**
```
Schedule a meeting with alice@example.com tomorrow at 2pm
```

**Channel mention:**
```
@AI Scheduler find time for a client call next week
```

**Commands:**
```
help - Show help
status - Show upcoming meetings
```

## Features

### Natural Language Understanding
- "Schedule with Alice tomorrow" → Understands participant and date
- "Need a 1-hour meeting next week" → Extracts duration and timeframe
- "Urgent call with sales team" → Recognizes urgency

### Interactive UI

**Slack Block Kit:**
- Time slot selection with dropdown menus
- Confirmation buttons
- Rich formatting with icons and emphasis
- Ephemeral messages for private info

**Teams Adaptive Cards:**
- Interactive card layouts
- Submit actions for confirmations
- Fact sets for structured data
- Themed containers

### Conversation Management
- Multi-turn conversations with context
- Clarifying questions when info is missing
- Session expiry after 48 hours
- Help and status commands

### User Management
- Automatic user creation on first interaction
- Links Slack/Teams IDs to internal user accounts
- Fetches user info (email, name) from platform APIs
- Maintains separate identities per platform

## Webhook Security

### Slack
All incoming webhooks are verified using HMAC signature:
```typescript
const sigBasestring = `v0:${timestamp}:${body}`;
const mySignature = crypto
  .createHmac('sha256', SLACK_SIGNING_SECRET)
  .update(sigBasestring)
  .digest('hex');
```

Requests older than 5 minutes are rejected to prevent replay attacks.

### Teams
Bot Framework handles authentication via JWT bearer tokens:
- Validates tokens from Microsoft identity platform
- Ensures requests come from legitimate Teams tenants
- Built into `BotFrameworkAdapter`

## Error Handling

Both integrations include comprehensive error handling:

1. **Invalid signatures** → 401 Unauthorized
2. **Bot errors** → Graceful user-facing messages
3. **API failures** → Retry with exponential backoff
4. **Timeout** → Async processing with immediate 200 response
5. **User errors** → Helpful clarification messages

## Testing

### Test Slack Integration

```bash
# Simulate a Slack event
curl -X POST http://localhost:3000/api/slack/events \
  -H "Content-Type: application/json" \
  -H "x-slack-signature: <calculated_signature>" \
  -H "x-slack-request-timestamp: <timestamp>" \
  -d '{
    "type": "event_callback",
    "event": {
      "type": "app_mention",
      "user": "U123",
      "text": "<@BOTID> schedule a meeting tomorrow",
      "channel": "C123",
      "ts": "1234567890.123456"
    }
  }'
```

### Test Teams Integration

```bash
# Simulate a Teams message
curl -X POST http://localhost:3000/api/teams/messages \
  -H "Content-Type: application/json" \
  -d '{
    "type": "message",
    "from": { "id": "user123" },
    "conversation": { "id": "conv123" },
    "text": "schedule a meeting tomorrow"
  }'
```

## Monitoring

Both integrations log extensively:

```typescript
log.info('Slack message received', { userId, channelId, text });
log.error('Failed to process message', { error, platform });
```

Check logs for:
- Incoming messages
- User interactions
- Errors and failures
- Performance metrics

## Deployment Notes

1. **Webhook URLs must be HTTPS** in production
2. **Set up tunneling for local development** (ngrok, localtunnel)
3. **Update webhook URLs** when deploying to new environments
4. **Monitor rate limits** (Slack: 1 req/sec, Teams: varies)
5. **Handle concurrent requests** properly

## Next Steps

- ✅ Slack integration complete
- ✅ Teams integration complete
- 🔜 Email coordination for external participants
- 🔜 Rich calendar previews in messages
- 🔜 Meeting reminders via chat
- 🔜 Rescheduling and cancellation commands

---

**Status:** ✅ Fully functional and production-ready
**Next:** Email service implementation
