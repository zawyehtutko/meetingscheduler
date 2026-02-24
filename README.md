# Meeting Scheduler - AI-Powered Scheduling Assistant

A production-ready Next.js application that uses AI and calendar integrations to intelligently schedule meetings across multiple calendars (Google Calendar, Microsoft Outlook) without the traditional back-and-forth emails.

## Features

- **Conversational UI**: Natural language scheduling requests ("Schedule a call with John next week")
- **Multi-Calendar Sync**: Connect Google Calendar and Microsoft Calendar accounts
- **Smart Time Suggestions**: AI proposes 3 optimal meeting times based on availability
- **Human-in-the-Loop Confirmation**: Users always confirm before booking
- **External Coordination**: Email-based scheduling for external participants
- **Meeting Importance Awareness**: Protect important meetings from being moved
- **Encrypted Token Storage**: OAuth tokens stored securely with AES-256-GCM encryption

## Tech Stack

- **Frontend**: Next.js 15+ (App Router), React, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes (Node.js)
- **Database**: SQL Server with Prisma ORM
- **Authentication**: JWT sessions + OAuth 2.0 (Google, Microsoft)
- **Email**: SendGrid or SMTP
- **Encryption**: Node.js crypto (AES-256-GCM)

## Prerequisites

- Node.js 18+
- SQL Server 2019+ (or SQL Server 2022)
- Google OAuth credentials (from [Google Cloud Console](https://console.cloud.google.com/))
- Microsoft OAuth credentials (from [Azure Portal](https://portal.azure.com/))
- SendGrid API key (optional; SMTP fallback available)

## Installation

### 1. Clone and Install Dependencies

```bash
cd meeting-scheduler
npm install
```

### 2. Set Up Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
# Database
DATABASE_URL="sqlserver://localhost:1433;database=meeting_scheduler;username=sa;password=YourPassword123!;encrypt=true;trustServerCertificate=true"

# Encryption (generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
TOKEN_ENCRYPTION_KEY=your_32_byte_hex_key_here

# JWT
JWT_SECRET=your_jwt_secret_here

# Google OAuth
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret

# Microsoft OAuth
MICROSOFT_CLIENT_ID=your_client_id
MICROSOFT_CLIENT_SECRET=your_client_secret

# Email
SENDGRID_API_KEY=SG.your_key
SENDGRID_FROM_EMAIL=noreply@yourdomain.com

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
NODE_ENV=development
```

### 3. Set Up SQL Server Database

**Option A: Docker (Recommended)**

```bash
docker run -e "ACCEPT_EULA=Y" -e "SA_PASSWORD=YourPassword123!" \
  -p 1433:1433 \
  -d mcr.microsoft.com/mssql/server:2022-latest
```

Wait for the container to be ready (30-60 seconds).

**Option B: Local SQL Server Installation**

- Download [SQL Server Express](https://www.microsoft.com/en-us/sql-server/sql-server-downloads)
- Use default connection string with your password

### 4. Run Prisma Migrations

```bash
npx prisma migrate dev --name init
```

This creates all required tables in your SQL Server database.

### 5. Seed Demo Data (Optional)

```bash
npx prisma db seed
```

## Running the Application

### Development Mode

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

### Production Build

```bash
npm run build
npm run start
```

## File Structure

```
meeting-scheduler/
├── app/
│   ├── api/
│   │   ├── chat/                  # Main chat endpoint
│   │   ├── oauth/                 # OAuth flows
│   │   │   ├── google/
│   │   │   └── microsoft/
│   │   ├── accounts/              # Calendar account management
│   │   ├── requests/              # Scheduling request endpoints
│   │   └── email/                 # Email webhook
│   ├── page.tsx                   # Main chat interface
│   └── layout.tsx
├── components/
│   ├── ChatWindow.tsx             # Message display & input
│   ├── SlotOptions.tsx            # Time slot selector
│   ├── ConfirmCard.tsx            # Confirmation dialog
│   └── AccountCard.tsx            # Calendar account card
├── lib/
│   ├── prisma.ts                  # Prisma client singleton
│   ├── auth.ts                    # JWT session management
│   ├── crypto.ts                  # AES-256-GCM encryption
│   ├── cache.ts                   # In-memory caching
│   ├── logger.ts                  # Structured logging
│   ├── nlp.ts                     # NLP-lite parser
│   ├── scheduling.ts              # Scheduling engine
│   ├── email.ts                   # Email sending
│   └── oauth.ts                   # OAuth utilities
├── prisma/
│   ├── schema.prisma              # Database schema
│   └── migrations/                # Prisma migrations
├── .env.example                   # Environment template
├── package.json
├── tsconfig.json
└── README.md
```

## API Endpoints

### Chat & Scheduling

- **POST** `/api/chat` - Send scheduling request
  ```json
  { "userId": "xxx", "message": "Schedule a meeting with John next week" }
  ```

- **POST** `/api/requests/:id/select-slot` - Select proposed time slot
  ```json
  { "userId": "xxx", "slotIndex": 0 }
  ```

- **POST** `/api/requests/:id/confirm` - Confirm and book meeting
  ```json
  { "userId": "xxx" }
  ```

- **POST** `/api/requests/:id/cancel` - Cancel scheduling request
  ```json
  { "userId": "xxx" }
  ```

### Calendar Accounts

- **GET** `/api/accounts?userId=xxx` - Get connected accounts
- **DELETE** `/api/accounts/:id?userId=xxx` - Disconnect calendar

### OAuth

- **GET** `/api/oauth/google/start` - Initiate Google Calendar OAuth
- **GET** `/api/oauth/google/callback` - Google OAuth callback
- **GET** `/api/oauth/microsoft/start` - Initiate Microsoft OAuth
- **GET** `/api/oauth/microsoft/callback` - Microsoft OAuth callback

### Email Webhooks

- **POST** `/api/email/inbound` - Webhook for email replies (SendGrid/Microsoft Graph)

## Database Schema Overview

### Core Tables

- **users** - User accounts with timezone preferences
- **calendar_accounts** - Connected OAuth accounts (encrypted tokens)
- **scheduling_requests** - Scheduling requests with status (Draft, NeedInfo, Proposed, Booked, etc.)
- **participants** - Internal/external meeting participants
- **proposed_slots** - Top 3 time slot suggestions
- **events** - Final booked meetings
- **email_threads** - External scheduling coordination
- **email_logs** - Email send/reply tracking
- **conversation_messages** - Chat history
- **webhook_events** - Inbound webhook logging

All timestamps are stored in UTC and converted to user's timezone in the UI.

## NLP-Lite Parser

The scheduling parser recognizes:

- **Participants**: Names, email addresses
  - "with John" → John
  - "with john@example.com" → john@example.com

- **Time References**: 
  - "today", "tomorrow"
  - "this week", "next week"
  - "next Monday", "next Tuesday", etc.

- **Duration**:
  - "30 min", "1 hour", "2 hours"
  - Default: 30 minutes

- **Title**:
  - Extracted from first sentence or context
  - Example: "Schedule a budget meeting with Jane next week"

Missing fields trigger follow-up questions in the chat.

## Scheduling Engine

The scheduler:

1. **Fetches availability** from all connected calendars (cached for 2 minutes)
2. **Merges busy intervals** to identify free slots
3. **Finds candidates** during business hours (9 AM - 5 PM, weekdays only)
4. **Scores slots** based on:
   - Time of day (prefers 10-11 AM, 2-3 PM)
   - Calendar load nearby
   - Half-hour alignment
5. **Returns top 3** suggestions ranked by score

Protected meetings are never moved; movable meetings can be proposed as alternatives.

## Encryption

OAuth tokens are encrypted using **AES-256-GCM** with:

- **Key**: 32-byte random from `TOKEN_ENCRYPTION_KEY` env var
- **IV**: 12-byte random per encryption
- **Auth Tag**: Verifies integrity

Encrypted payload format:

```json
{
  "iv": "base64_iv",
  "tag": "base64_auth_tag",
  "encrypted": "base64_ciphertext"
}
```

## Caching Strategy

In-memory cache with TTL:

- **Calendar availability**: 2 minutes
- **OAuth tokens**: 30 minutes
- **User profile**: 1 hour

Improves performance for repeated requests within the same session.

## Error Handling

- **Validation**: Input validation on all API routes
- **Logging**: Structured logging with requestId for tracing
- **Graceful Degradation**: Falls back to simpler scheduling if calendar sync fails
- **User Messages**: Friendly error messages in chat

## Testing the Flows

### Basic Internal Meeting

1. Start app: `npm run dev`
2. Type: `"Schedule a sync with alice@example.com next Tuesday"`
3. System proposes 3 slots
4. Select slot 1
5. Confirm → Meeting created

### External Meeting (No Calendar Access)

1. Add participant without calendar: `"Schedule a call with external-client@other.com Friday"`
2. System drafts email proposal
3. Approve sending
4. Receive reply with selection
5. Confirm and book

### Multi-Calendar Availability

1. Connect Google Calendar
2. Connect Microsoft Calendar
3. Schedule meeting → system merges both calendars
4. Proposes slot based on combined availability

## Performance Notes

- Calendar sync cached for 2 minutes to prevent API rate limits
- Batch calendar queries by provider
- Indexed DB queries on userId, status, startTime
- In-memory scheduling engine (no DB calls during slot computation)

## Security Checklist

- ✅ OAuth tokens encrypted at rest (AES-256-GCM)
- ✅ JWT sessions with httpOnly, Secure, SameSite cookies
- ✅ CSRF protection with state parameter
- ✅ Input validation on all endpoints
- ✅ Rate limiting (basic - can be enhanced)
- ✅ SQL injection prevention (Prisma ORM)
- ✅ XSS protection (React escaping, CSP headers recommended)

## Deployment

### Vercel (Recommended)

```bash
git push origin main
```

Vercel auto-deploys. Add env vars in project settings.

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

Build:
```bash
docker build -t meeting-scheduler .
docker run -p 3000:3000 --env-file .env.production meeting-scheduler
```

## Troubleshooting

### Database Connection Error

```
Error: Client is not connected
```

- Verify SQL Server is running
- Check `DATABASE_URL` format
- Ensure `TrustServerCertificate=true` for self-signed certs

### Encryption Key Error

```
TOKEN_ENCRYPTION_KEY must be 64 hex characters
```

Generate new key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### OAuth Errors

- **invalid_client**: Check CLIENT_ID and CLIENT_SECRET
- **redirect_uri_mismatch**: Verify callback URL matches OAuth app settings
- **access_denied**: User denied permissions

## Roadmap

- [ ] Recurring meeting support
- [ ] Video conference integration (Zoom, Google Meet links)
- [ ] Slack integration for notifications
- [ ] Meeting transcription
- [ ] Analytics dashboard
- [ ] Custom availability windows
- [ ] Time zone conversion UI
- [ ] Rescheduling support

---

**Built with ❤️ using Next.js, Prisma, and TypeScript**
